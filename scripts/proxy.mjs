import crypto from "node:crypto";
import http from "node:http";
import net from "node:net";

const HOST = "127.0.0.1";
const PORT = Number(process.env.PROXY_PORT || 8888);
const PROXY_TOKEN = (process.env.PROXY_TOKEN || "").trim();
const ALLOWED_HOSTS = (process.env.PROXY_ALLOWED_HOSTS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const ALLOWED_PORTS = new Set(
  (process.env.PROXY_ALLOWED_PORTS || "443,80")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535),
);

function isAuthorized(req) {
  if (!PROXY_TOKEN) return true;
  const header = req.headers["proxy-authorization"];
  if (typeof header !== "string") return false;
  const token = header.replace(/^(Bearer|Basic)\s+/i, "").trim();
  const decoded = header.toLowerCase().startsWith("basic ")
    ? Buffer.from(token, "base64")
        .toString("utf8")
        .replace(/^[^:]*:/, "")
    : token;
  const a = Buffer.from(decoded);
  const b = Buffer.from(PROXY_TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isPrivateOrLocalHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost")) return true;
  if (
    host === "::1" ||
    host === "::" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isTargetAllowed(hostname, port) {
  if (!hostname || !ALLOWED_PORTS.has(port)) return false;
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (ALLOWED_HOSTS.length > 0) {
    return ALLOWED_HOSTS.some((pattern) =>
      pattern.startsWith("*.")
        ? host.endsWith(pattern.slice(1)) && host.length > pattern.length - 1
        : host === pattern,
    );
  }
  return !isPrivateOrLocalHost(host);
}

const server = http.createServer((req, res) => {
  if (!isAuthorized(req)) {
    res.writeHead(407, {
      "Proxy-Authenticate": 'Basic realm="JiraBoard Proxy"',
      "Content-Type": "text/plain",
    });
    res.end("Proxy authentication required.\n");
    return;
  }

  if (!req.url || !req.url.startsWith("http://")) {
    res.writeHead(405, { "Content-Type": "text/plain" });
    res.end("HTTP CONNECT proxy for JiraBoard.\n");
    return;
  }

  const target = new URL(req.url);
  const targetPort = Number(target.port) || 80;
  if (!isTargetAllowed(target.hostname, targetPort)) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Target host or port is not allowed.\n");
    return;
  }

  const proxyReq = http.request(
    {
      hostname: target.hostname,
      port: targetPort,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers: req.headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );

  proxyReq.on("error", (err) => {
    if (!res.headersSent) res.writeHead(502);
    res.end(`Proxy error: ${err.message}`);
  });
  req.pipe(proxyReq, { end: true });
});

server.on("connect", (req, clientSocket, head) => {
  if (!isAuthorized(req)) {
    clientSocket.write(
      'HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="JiraBoard Proxy"\r\n\r\n',
    );
    clientSocket.destroy();
    return;
  }

  const lastColon = (req.url || "").lastIndexOf(":");
  const hostname = lastColon > 0 ? req.url.slice(0, lastColon) : req.url || "";
  const port = lastColon > 0 ? Number(req.url.slice(lastColon + 1)) || 443 : 443;

  if (!isTargetAllowed(hostname, port)) {
    clientSocket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    clientSocket.destroy();
    return;
  }

  const upstreamSocket = net.connect(port, hostname, () => {
    clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head && head.length > 0) {
      upstreamSocket.write(head);
    }
    upstreamSocket.pipe(clientSocket);
    clientSocket.pipe(upstreamSocket);
  });

  const closeBoth = () => {
    upstreamSocket.destroy();
    clientSocket.destroy();
  };

  upstreamSocket.on("error", (err) => {
    if (clientSocket.writable) {
      clientSocket.write(`HTTP/1.1 502 Bad Gateway\r\n\r\n${err.message}`);
    }
    closeBoth();
  });
  clientSocket.on("error", closeBoth);
});

server.listen(PORT, HOST, () => {
  console.log(`[proxy] Listening on http://${HOST}:${PORT}`);
});
