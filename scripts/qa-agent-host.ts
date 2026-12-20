import { mkdtemp, rm } from "node:fs/promises";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentRequestHandler } from "../server/agent-http";
import { libraryRequest } from "../server/library-service";

// Tests create real profiles, install skills and stream responses. The preview
// chosen by the caller supplies only the UI, never the writable service state.
export async function startQaAgentHost(frontend: string) {
  const source = new URL(frontend);
  if (
    source.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(source.hostname) ||
    source.username ||
    source.password
  )
    throw new Error("Agent checks need a local HTTP editor preview.");
  const root = await mkdtemp(join(tmpdir(), "forma-qa-agent-"));
  const server = createServer();
  const close = async () => {
    if (server.listening) {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    }
    await rm(root, { recursive: true, force: true });
  };
  try {
    const agent = createAgentRequestHandler({
      configDir: join(root, "config"),
      workspaceDir: root,
      env: {},
      origins: [],
      allowSameHostLoopback: true,
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing QA port");
    const host = "127.0.0.1:" + address.port;
    const origin = "http://" + host;
    const library = libraryRequest({
      directory: join(root, "libraries"),
      origins: [origin],
    });
    server.on("request", (req, res) => {
      const target = req.url ?? "/";
      const pathname = target.split("?")[0];
      if (
        req.headers.host !== host ||
        !target.startsWith("/") ||
        target.startsWith("//")
      ) {
        res.writeHead(403).end();
        return;
      }
      if (pathname.startsWith("/libraries/")) {
        void library(req, res);
        return;
      }
      if (
        /^\/(?:api\/agent|mcp|api\/a2a|\.well-known)(?:\/|$)/.test(pathname)
      ) {
        void agent(req, res);
        return;
      }
      if (
        !["GET", "HEAD"].includes(req.method ?? "") ||
        pathname.startsWith("/api/")
      ) {
        res.writeHead(405).end();
        return;
      }
      const upstream = request(
        source.origin,
        {
          path: target,
          method: req.method,
          headers: { accept: req.headers.accept ?? "*/*" },
        },
        (file) => {
          if (file.headers.location) {
            file.resume();
            res.writeHead(502).end();
            return;
          }
          res.writeHead(file.statusCode ?? 502, file.headers);
          file.on("error", () => res.destroy());
          file.pipe(res);
        },
      );
      upstream.on("error", () => {
        if (!res.headersSent) res.writeHead(502);
        res.end();
      });
      res.on("close", () => upstream.destroy());
      upstream.end();
    });
    return {
      url: origin + source.pathname + source.search + source.hash,
      root,
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
