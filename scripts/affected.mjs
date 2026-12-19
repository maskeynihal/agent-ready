// Reads `depcruise --affected <base> --output-type json` on stdin and prints Markdown:
// the modules changed, the modules that depend on them, and the tests that exercise them.
let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  const { modules = [] } = JSON.parse(raw || "{}");
  const isTest = (p) => /\.(test|int\.test|spec)\.tsx?$/.test(p) || /^e2e\//.test(p);
  const changed = modules.filter((m) => m.matchesReaches).map((m) => m.source);
  const rest = modules.filter((m) => !m.matchesReaches).map((m) => m.source);
  const dependents = rest.filter((p) => !isTest(p));
  const tests = rest.filter(isTest);
  const list = (xs) => (xs.length ? xs.map((x) => `- \`${x}\``).join("\n") : "- none");
  console.log(`**Changed modules (${changed.length})**\n${list(changed)}\n`);
  console.log(
    `**Code that depends on them, directly or indirectly (${dependents.length})**\n${list(dependents)}\n`,
  );
  console.log(`**Tests that exercise them (${tests.length})**\n${list(tests)}`);
});
