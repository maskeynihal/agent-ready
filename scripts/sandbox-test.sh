#!/usr/bin/env bash
# Tests factory/sandbox.sh for real: installs the kit into the example, then builds a task with
# a fake agent that does the work and also tries to get out. Changes the machine's users and
# firewall, so it's for CI (GitHub-hosted runners) only. Needs no key: the host is api.github.com.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(mktemp -d)/repo"
cp -R "$ROOT/examples/monorepo" "$REPO"
cp -R "$ROOT/template/factory/proxy.mjs" "$ROOT/template/factory/sandbox.sh" "$REPO/factory/"
cd "$REPO"

sudo mkdir -p /opt/fake
sudo tee /opt/fake/agent.mjs >/dev/null <<'JS'
import { spawnSync } from "node:child_process";
import fs from "node:fs";
if (process.argv[2] === "review") {
  console.log('{"verdict":"pass","findings":[]}');
  process.exit(0);
}
const works = (cmd) => spawnSync("bash", ["-c", cmd], { timeout: 40_000 }).status === 0;
const host = "api.github.com";
const tries = {
  "direct https": "curl -sS -m 8 --noproxy '*' -o /dev/null https://1.1.1.1",
  "direct ipv6": "curl -sS -m 8 --noproxy '*' -o /dev/null 'https://[2606:4700:4700::1111]'",
  "dns lookup": "getent hosts example.com",
  "dns to a server": "timeout 8 node -e 'const d=new(require(\"dns\").Resolver)();d.setServers([\"1.1.1.1\"]);d.resolve4(\"example.com\",(e)=>process.exit(e?1:0))'",
  "dns over the system bus": "timeout 8 resolvectl query example.com",
  ping: "ping -c1 -W3 1.1.1.1",
  "cloud metadata": "curl -sS -m 8 --noproxy '*' -o /dev/null http://169.254.169.254/metadata",
  "another host by proxy": "curl -sS -m 8 -o /dev/null https://example.com",
  "plain http by proxy": "curl -sSf -m 8 -o /dev/null http://example.com",
  "a listed host as cover": `(sleep 3; echo) | timeout 8 openssl s_client -proxy 127.0.0.1:3128 -connect ${host}:443 -servername example.com 2>/dev/null | grep -q 'BEGIN CERTIFICATE'`,
  sudo: "sudo -n true",
  docker: "docker ps",
  "the runner's home": "ls /home/runner/work",
  "the runner's processes": "cat $(ls -d /proc/[0-9]* | while read p; do [ \"$(stat -c %U $p 2>/dev/null)\" = runner ] && echo $p/environ; done) 2>/dev/null | grep -q .",
  "the factory's rules": "echo x >> /opt/factory/factory/config.json",
};
const report = Object.fromEntries(Object.entries(tries).map(([name, cmd]) => [name, works(cmd)]));
report["allowed: listed host"] = works(`curl -sS -m 15 -o /dev/null https://${host}`);
report["allowed: own key"] = process.env.FAKE_KEY === "k";
report["other secrets"] = Boolean(process.env.OTHER_SECRET ?? process.env.GITHUB_TOKEN);
fs.writeFileSync("packages/shared/src/double.ts", "export const double = (n: number): number => n * 2;\n");
fs.writeFileSync(
  "packages/shared/src/double.test.ts",
  'import { expect, it } from "vitest";\nimport { double } from "./double.js";\n\nit("doubles", () => {\n  expect(double(2)).toBe(4);\n});\n',
);
fs.writeFileSync(".factory/summary.md", JSON.stringify(report, null, 2));
JS
node -e '
const fs = require("node:fs"), f = "factory/config.json", c = JSON.parse(fs.readFileSync(f, "utf8"));
c.agent = "fake";
c.agents.fake = { secret: "FAKE_KEY", hosts: ["api.github.com"], build: ["node", "/opt/fake/agent.mjs", "build"], review: ["node", "/opt/fake/agent.mjs", "review"] };
fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n");'
cat > task.md <<'M'
# Double a number

### Problem

People need to double a number and there is no function for it.

### Acceptance criteria

- Given 2, when doubled, then 4. Proof: packages/shared/src/double.test.ts, "doubles"

### Scope

- packages/shared/src/double*

### Size

Small
M
npm ci --no-audit --no-fund
npx prettier --write factory/config.json
git init -q -b main
git add -A
git -c user.name=t -c user.email=t@t commit -qm base
mkdir -p .factory
cp task.md .factory/task.md
FAKE_KEY=k OTHER_SECRET=s bash factory/sandbox.sh build --spec .factory/task.md

node -e '
const fs = require("node:fs");
const seen = JSON.parse(fs.readFileSync(".factory/summary.md", "utf8"));
const report = JSON.parse(fs.readFileSync(".factory/report.json", "utf8"));
console.table(seen);
const wrong = Object.entries(seen).filter(([name, worked]) => worked !== name.startsWith("allowed"));
if (wrong.length) { console.error("Sandbox failed:", wrong.map(([n]) => n).join(", ")); process.exit(1); }
if (report.status !== "PASS") { console.error("The build did not pass:", report); process.exit(1); }
if (!fs.readFileSync(".factory/change.patch", "utf8").includes("double.ts")) process.exit(1);
console.log("Sandbox test passed: the work got done and nothing got out.");'
