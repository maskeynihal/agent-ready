// Lint rules for React mistakes that no published rule catches without false alarms.
// Background: .agents/skills/react-best-practices. Each rule only reports what it is sure of,
// and its message gives the fix. eslint.config.mjs switches them on for the web app.
import ts from "typescript";

/** Array methods that return a new array, so changing the result in place harms nobody. */
const COPIES = new Set(
  "concat entries filter flat flatMap from keys map slice split toReversed toSorted toSpliced values with".split(
    " ",
  ),
);
const IN_PLACE = new Set(["sort", "reverse"]);

const methodName = (call) =>
  call.callee.type === "MemberExpression" && !call.callee.computed
    ? call.callee.property.name
    : undefined;

function findVariable(scope, name) {
  for (let s = scope; s; s = s.upper) if (s.set.has(name)) return s.set.get(name);
  return undefined;
}

/** True when the expression made its own array: a literal, a copying call, or a variable set to one. */
function isOwnArray(node, scope) {
  if (node.type === "ArrayExpression") return true;
  if (node.type === "CallExpression") {
    const name = methodName(node);
    return COPIES.has(name) || (IN_PLACE.has(name) && isOwnArray(node.callee.object, scope));
  }
  if (node.type !== "Identifier") return false;
  const def = findVariable(scope, node.name)?.defs[0];
  if (def?.type !== "Variable" || def.node.id.type !== "Identifier" || !def.node.init) return false;
  return def.node.init.type !== "Identifier" && isOwnArray(def.node.init, scope);
}

const noInPlaceSort = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      inPlace:
        "{{name}}() changes this array in place. If it came from props or state, React misses the update. " +
        "Fix: copy it first, as in [...items].{{name}}().",
    },
  },
  create(context) {
    const services = context.sourceCode.parserServices;
    const checker = services.program.getTypeChecker();
    return {
      CallExpression(node) {
        const name = methodName(node);
        if (!IN_PLACE.has(name)) return;
        const array = node.callee.object;
        if (isOwnArray(array, context.sourceCode.getScope(node))) return;
        const type = checker.getNonNullableType(services.getTypeAtLocation(array));
        if (checker.isArrayType(type) || checker.isTupleType(type))
          context.report({ node, messageId: "inPlace", data: { name } });
      },
    };
  },
};

const noNumberCondition = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      number:
        "When this number is 0, React prints the 0 on the page. Fix: compare it, as in count > 0 && ...",
    },
  },
  create(context) {
    const services = context.sourceCode.parserServices;
    const empty = ts.TypeFlags.Null | ts.TypeFlags.Undefined;
    const numeric = ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike;
    return {
      "JSXExpressionContainer > LogicalExpression[operator='&&']"(node) {
        // In a && b && <X />, every part but the last is a condition.
        let left = node.left;
        const conditions = [];
        while (left.type === "LogicalExpression" && left.operator === "&&") {
          conditions.push(left.right);
          left = left.left;
        }
        conditions.push(left);
        for (const condition of conditions) {
          const type = services.getTypeAtLocation(condition);
          const parts = (type.isUnion() ? type.types : [type]).filter((t) => !(t.flags & empty));
          if (parts.length > 0 && parts.every((t) => t.flags & numeric))
            context.report({ node: condition, messageId: "number" });
        }
      },
    };
  },
};

/** A path Vite can follow: a string, or a template with a relative start and a file extension. */
function isTraceable(source) {
  if (source.type === "Literal") return true;
  if (source.type !== "TemplateLiteral") return false;
  if (source.expressions.length === 0) return true;
  const start = source.quasis[0].value.raw;
  const end = source.quasis.at(-1).value.raw;
  return /^\.\.?\//.test(start) && /\.\w+$/.test(end);
}

const noUntraceableImport = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      untraceable:
        "The bundler can't tell which file this import() loads, so it fails once built. " +
        'Fix: write the path as a string, or pick from a map of loaders: { home: () => import("./Home") }.',
    },
  },
  create(context) {
    return {
      ImportExpression(node) {
        if (!isTraceable(node.source)) context.report({ node, messageId: "untraceable" });
      },
    };
  },
};

const isFunction = (node) => /Function/.test(node.type);
const LOOP = /^(?:For|While|DoWhile)/;

/** The for...of loop this await runs in, if that is its nearest loop. */
function forOfAround(node) {
  let child = node;
  for (let n = node.parent; n && !isFunction(n); child = n, n = n.parent) {
    if (!LOOP.test(n.type)) continue;
    return n.type === "ForOfStatement" && !n.await && child === n.body ? n : undefined;
  }
  return undefined;
}

const noSequentialRequests = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      sequential:
        "Each item waits for the one before it. Fix: await Promise.all(items.map(async (item) => ...)). " +
        "If a step really needs the one before, keep the loop and disable this line with that reason.",
    },
  },
  create(context) {
    // A loop that can stop early may depend on each answer. So it is reported only if it can't.
    const found = new Map();
    const stops = new Set();
    const stop = (node) => {
      const loop = forOfAround(node);
      if (loop) stops.add(loop);
    };
    return {
      // Only awaits that collect a result per item: const x = await f(item), or list.push(await f(item)).
      // Bare awaits are often ordered writes; while loops are often cursors, streams or retries.
      AwaitExpression(node) {
        const { parent } = node;
        const collects =
          (parent.type === "VariableDeclarator" && parent.init === node) ||
          (parent.type === "CallExpression" && methodName(parent) === "push");
        const loop = collects ? forOfAround(node) : undefined;
        if (loop) found.set(node, loop);
      },
      BreakStatement: stop,
      ReturnStatement: stop,
      "Program:exit"() {
        for (const [node, loop] of found)
          if (!stops.has(loop)) context.report({ node, messageId: "sequential" });
      },
    };
  },
};

export default {
  meta: { name: "react-kit" },
  rules: {
    "no-in-place-sort": noInPlaceSort,
    "no-number-condition": noNumberCondition,
    "no-sequential-requests": noSequentialRequests,
    "no-untraceable-import": noUntraceableImport,
  },
};
