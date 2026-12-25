// Claude Code only loads skills from .claude/skills and rules from .claude/rules by itself. The kit
// keeps the shared copies in .agents/skills and .cursor/rules, where other agents look, so Claude
// Code gets short entries that point at them. There is still one copy of each to edit.
// Entries are files, not symlinks: Git on Windows checks a symlink out as plain text.
const SKILL = /^\.agents\/skills\/([\w-]+)\/SKILL\.md$/;
const RULE = /^\.cursor\/rules\/([\w-]+)\.mdc$/;

export const isShared = (rel) => SKILL.test(rel) || RULE.test(rel);

/** True for a generated entry. */
export const isEntry = (rel) => /^\.claude\/(?:skills|rules)\//.test(rel);

/** Frontmatter and body of a skill or rule, or null if it has none. */
export function splitFrontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---(?:\n([\s\S]*))?$/.exec(text.replace(/\r\n/g, "\n"));
  if (!m) return null;
  const field = (name) => {
    // A value may go on over indented lines, after ">" or "|" or by itself.
    const [, first, more] = new RegExp(`^${name}:[ \\t]*(.*)((?:\\n[ \\t]+\\S.*)*)`, "m").exec(m[1]) ?? [];
    if (first === undefined) return undefined;
    if (!more) return first.trim() || undefined;
    const lines = [first.replace(/^[>|][+-]?$/, ""), ...more.split("\n")].map((l) => l.trim()).filter(Boolean);
    return /^["']/.test(lines[0]) ? lines.join(" ") : JSON.stringify(lines.join(" "));
  };
  return { body: m[2] ?? "", field, front: m[1] };
}

const unquote = (s) => s.trim().replace(/^(["'])((?:(?!\1).)*)\1$/, "$2");

/** A Cursor rule's globs: one, several split by commas (not those inside braces), or a YAML list. */
export function globsOf({ front, field }) {
  const yamlList = /^globs:[ \t]*\n((?:[ \t]*- .*(?:\n|$))+)/m.exec(front)?.[1];
  if (yamlList) return [...yamlList.matchAll(/- (.*)/g)].map((m) => unquote(m[1]));
  const inline = field("globs");
  if (!inline) return [];
  const list = /^\[(.*)\]$/.exec(inline)?.[1] ?? unquote(inline);
  return list.split(/,(?![^{]*\})/).map(unquote).filter(Boolean);
}

const entry = (path, front, text) => ({ path, content: `---\n${front}\n---\n\n${text}` });
const paths = (globs) => `paths:\n${globs.map((g) => `  - ${JSON.stringify(g)}`).join("\n")}`;

/**
 * Entries for the skills and rules a repo has.
 * shared: path -> text of every skill and Cursor rule in the repo. fallback: rules the repo has no
 * Cursor copy of, whose entry holds the whole text instead of a pointer.
 */
export function claudeEntries(shared, fallback = new Map()) {
  const out = [];
  for (const [rel, text] of shared) {
    const parts = splitFrontmatter(text);
    const skill = SKILL.exec(rel)?.[1];
    const description = parts?.field("description");
    if (skill && description) {
      const front = `name: ${skill}\ndescription: ${description}`;
      out.push(entry(`.claude/skills/${skill}/SKILL.md`, front, `Read \`${rel}\` and follow it step by step. Edit that file, not this one: every agent shares it.\n`));
    }
    const globs = parts && RULE.test(rel) ? globsOf(parts) : [];
    if (globs.length) {
      out.push(entry(entryFor(rel), paths(globs), `Read \`${rel}\` and follow it when you change these files. Edit that file, not this one: Cursor shares it.\n`));
    }
  }
  for (const [rel, text] of fallback) {
    const parts = splitFrontmatter(text);
    const globs = globsOf(parts);
    if (globs.length && !shared.has(rel)) out.push(entry(entryFor(rel), paths(globs), parts.body));
  }
  return out;
}

/** Where a shared file's entry lives. */
export function entryFor(rel) {
  const skill = SKILL.exec(rel)?.[1];
  return skill ? `.claude/skills/${skill}/SKILL.md` : `.claude/rules/${RULE.exec(rel)[1]}.md`;
}
