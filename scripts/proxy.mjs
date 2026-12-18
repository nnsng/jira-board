import http from "node:http";
import net from "node:net";

const HOST = "127.0.0.1";
const PORT = Number(process.env.PROXY_PORT || 8888);

const server = http.createServer((req, res) => {
  if (!req.url || !req.url.startsWith("http://")) {
    res.writeHead(405, { "Content-Type": "text/plain" });
    res.end("HTTP CONNECT proxy for JiraBoard.\n");
    return;
  }

  const target = new URL(req.url);
  const proxyReq = http.request(
    {
      hostname: target.hostname,
      port: target.port || 80,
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
  const [hostname, portStr] = (req.url || "").split(":");
  const port = Number(portStr) || 443;

  if (!hostname) {
    clientSocket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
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
