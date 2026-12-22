// The only way out for the build job (factory/sandbox.sh): a small HTTPS proxy with an
// allowlist. Usage: node proxy.mjs <port> <host,host:port,...>
//
// It allows CONNECT to the listed hosts and nothing else. It also reads the server name in the
// TLS greeting: hosts on a shared network, such as a CDN, sit behind the same addresses, so
// checking only the CONNECT line would let a client greet a different site on the same network.
import http from "node:http";
import net from "node:net";

const HELLO_LIMIT = 64 * 1024;

export function parseHosts(list) {
  const entries = list.split(",").map((h) => h.trim().toLowerCase());
  return new Set(entries.filter(Boolean).map((h) => (h.includes(":") ? h : `${h}:443`)));
}

/** The server name in a TLS ClientHello. null: not complete yet. "": not TLS, or no name. */
export function serverName(data) {
  if (data.length < 5) return data.length && data[0] !== 22 ? "" : null;
  if (data[0] !== 22) return "";
  const end = 5 + data.readUInt16BE(3);
  if (data.length < end) return null;
  try {
    return nameIn(data.subarray(5, end));
  } catch {
    return ""; // cut short or malformed: refuse it
  }
}

function nameIn(hello) {
  if (hello[0] !== 1) return "";
  let at = 38; // type, length, version and random
  at += 1 + hello.readUInt8(at); // session id
  at += 2 + hello.readUInt16BE(at); // cipher suites
  at += 1 + hello.readUInt8(at); // compression
  const end = at + 2 + hello.readUInt16BE(at);
  at += 2;
  while (at < end) {
    const type = hello.readUInt16BE(at);
    const size = hello.readUInt16BE(at + 2);
    if (type === 0) {
      const length = hello.readUInt16BE(at + 7);
      return hello.toString("latin1", at + 9, at + 9 + length).toLowerCase();
    }
    at += 4 + size;
  }
  return "";
}

/** Pass the connection on once its greeting names the host it asked for. */
function tunnel(client, head, host, port, refuse) {
  let seen = head;
  const check = (chunk) => {
    seen = Buffer.concat([seen, chunk]);
    const name = serverName(seen);
    if (name === null && seen.length < HELLO_LIMIT) return;
    client.off("data", check);
    client.pause();
    if (name !== host) {
      refuse(`${host}:${port}, but the TLS greeting names "${name ?? ""}"`);
      client.destroy();
      return;
    }
    const upstream = net.connect(port, host, () => {
      upstream.write(seen);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  };
  client.on("data", check);
  client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
}

export function createProxy(allowed, log = () => undefined) {
  const refuse = (what) => {
    log(`refused ${JSON.stringify(what.slice(0, 200))}`);
  };
  const server = http.createServer((req, res) => {
    refuse(`plain HTTP to ${req.url ?? ""}`);
    res.writeHead(403).end("Only HTTPS to allowed hosts.\n");
  });
  server.on("connect", (req, client, head) => {
    client.on("error", () => client.destroy());
    const target = (req.url ?? "").toLowerCase();
    if (!allowed.has(target)) {
      refuse(target);
      client.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    const [host, port] = target.split(":");
    tunnel(client, head, host, Number(port), refuse);
  });
  return server;
}

if (process.argv[2]) {
  const [port, hosts] = process.argv.slice(2);
  const log = (line) => console.error(`factory proxy: ${line}`);
  createProxy(parseHosts(hosts ?? ""), log).listen(Number(port), "127.0.0.1");
}
