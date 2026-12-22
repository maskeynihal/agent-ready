#!/usr/bin/env bash
# Runs a step of the factory where new code, and the agent that writes it, can do least harm. For GitHub-hosted Linux
# runners, which are thrown away afterwards: it adds a user and changes the firewall.
#
#   bash factory/sandbox.sh build --spec .factory/spec.json
#   bash factory/sandbox.sh gate --spec .factory/spec.json
#
# Everything the agent starts, the repository's own checks included:
#   - runs as its own user, with no sudo, in a copy of the code outside the runner's home;
#   - can't edit the factory's rules, which are in a folder that belongs to root;
#   - has no network, except this machine and the model hosts in factory/config.json.
# If any of that can't be set up and proven, it stops before the agent starts.
set -euo pipefail

if [ "${RUNNER_ENVIRONMENT:-}" != "github-hosted" ] && [ "${FACTORY_SANDBOX_ANYWAY:-}" != "yes" ]; then
  echo "sandbox: this changes the machine's users, DNS and firewall, so it only runs on GitHub-hosted runners." >&2
  echo "sandbox: on a throwaway machine of your own, set FACTORY_SANDBOX_ANYWAY=yes." >&2
  exit 2
fi

agent=factory-agent
port=3128
rules=/opt/factory
work="/home/$agent/work"
here="$PWD"
source="$(cd "$(dirname "$0")/.." && pwd)" # the rules come from beside this script
setting() { node -p "const c = require('$source/factory/config.json'); const a = c.agents[c.agent]; $1"; }
hosts="$(setting '(a.hosts ?? []).join(",")')"
secret="$(setting 'a.secret')"
die() {
  echo "sandbox: $1. Nothing was built." >&2
  exit 2
}
[ -n "$hosts" ] || die "factory/config.json lists no hosts for this agent"

sudo useradd --create-home --shell /bin/bash "$agent"
sudo mkdir -p "$rules/scripts"
sudo cp "$source/scripts/factory.mjs" "$source/scripts/guard.mjs" "$rules/scripts/"
sudo cp -R "$source/factory" "$rules/factory"
sudo chown -R root:root "$rules"
sudo chmod -R go-w,a+rX "$rules"
sudo cp -a "$here" "$work"
sudo chown -R "$agent:$agent" "/home/$agent"

# The proxy runs as the runner, outside the agent's reach.
node "$rules/factory/proxy.mjs" "$port" "$hosts" &
proxy=$!
finish() {
  sudo pkill -KILL -u "$agent" || true
  kill "$proxy" 2>/dev/null || true
}
trap finish EXIT

# Names are looked up by the proxy, not by the agent: a lookup can carry data out too. The
# system's resolver answers any user over a local socket, so replace it with a plain one.
upstream=/run/systemd/resolve/resolv.conf
if [ -f "$upstream" ]; then
  sudo cp --remove-destination "$(readlink -f "$upstream")" /etc/resolv.conf
  sudo systemctl mask --now systemd-resolved.service
fi

for table in iptables ip6tables; do
  rule() { sudo "$table" -A OUTPUT -m owner --uid-owner "$agent" "$@"; }
  rule -p udp --dport 53 -j REJECT
  rule -p tcp --dport 53 -j REJECT
  rule -o lo -j ACCEPT
  rule -j REJECT
done

as_agent() {
  sudo -H --preserve-env="$secret" -u "$agent" env -C "$work" \
    PATH="$PATH" CI=true CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 \
    HTTPS_PROXY="http://127.0.0.1:$port" HTTP_PROXY="http://127.0.0.1:$port" \
    https_proxy="http://127.0.0.1:$port" http_proxy="http://127.0.0.1:$port" \
    NO_PROXY=localhost,127.0.0.1,::1 no_proxy=localhost,127.0.0.1,::1 "$@"
}
reaches() { as_agent curl -sS -o /dev/null --connect-timeout 5 -m 15 "$@" 2>/dev/null; }

# Prove it, rather than trust the rules above.
if as_agent sudo -n true 2>/dev/null; then die "the agent's user has sudo"; fi
if as_agent test -r "$HOME/.bashrc" || as_agent test -w "$rules/factory/config.json"; then
  die "the agent can reach files it shouldn't"
fi
if reaches --noproxy '*' https://1.1.1.1; then die "the agent has direct internet access"; fi
if as_agent getent hosts example.com >/dev/null; then die "the agent can look up names"; fi
if reaches https://example.com; then die "the proxy lets other hosts through"; fi
first="${hosts%%,*}"
reaches "https://$first" || die "$first can't be reached through the proxy"
echo "sandbox: ready. The agent can reach only: $hosts"

code=0
as_agent node "$rules/scripts/factory.mjs" "$@" || code=$?

# Read the results as the agent, so a link in place of a file can't expose one of ours.
mkdir -p .factory
for name in change.patch report.json summary.md; do
  if as_agent test -f ".factory/$name"; then
    as_agent head -c 20000000 ".factory/$name" >".factory/$name"
  fi
done
exit "$code"
