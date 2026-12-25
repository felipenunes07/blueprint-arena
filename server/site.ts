import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".json": "application/json",
};
export const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

type Api = { handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> };

/** Serves the built site and the API. `origin` is the public https address, or "" when used on this machine only. */
export function createSite(dist: string, api: Api, origin: string) {
  if (!existsSync(join(dist, "index.html"))) throw new Error("The site isn't built yet. Run: npm run build");
  // Everything is read once at start, so a request can only ever reach these files.
  const files = new Map(readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => {
    const full = join(f.parentPath, f.name);
    const body = readFileSync(full);
    const type = TYPES[extname(f.name)] ?? "application/octet-stream";
    const text = /^(text|application\/json|image\/svg)/.test(type);
    const path = full.slice(dist.length).replaceAll("\\", "/");
    return [path, { type, body, br: text ? brotliCompressSync(body) : undefined, gzip: text ? gzipSync(body) : undefined, tag: createHash("sha256").update(body).digest("base64url").slice(0, 20) }];
  }));

  return async (req: IncomingMessage, res: ServerResponse) => {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    const url = req.url?.startsWith("/") ? req.url : "/";
    if (origin) {
      if (req.headers["x-forwarded-proto"] === "http") {
        res.writeHead(308, { Location: origin + url });
        return void res.end();
      }
      res.setHeader("Strict-Transport-Security", "max-age=31536000");
    }
    if (await api.handle(req, res)) return;
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      return void res.end();
    }
    const path = url.split("?")[0]!;
    // Addresses such as /design/12 are pages inside the app. A missing file is just missing.
    const file = files.get(path) ?? (extname(path) ? undefined : files.get("/index.html"));
    if (!file) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return void res.end("Not found");
    }
    // Names in /assets change whenever their content does, so browsers can keep them.
    res.setHeader("Cache-Control", path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
    res.setHeader("Vary", "Accept-Encoding");
    const accepted = String(req.headers["accept-encoding"] ?? "");
    const encoding = file.br && /\bbr\b/.test(accepted) ? "br" : file.gzip && /\bgzip\b/.test(accepted) ? "gzip" : undefined;
    const tag = `"${file.tag}${encoding ? `-${encoding}` : ""}"`;
    res.setHeader("ETag", tag);
    if (req.headers["if-none-match"] === tag) {
      res.writeHead(304);
      return void res.end();
    }
    const body = (encoding && file[encoding]) || file.body;
    if (encoding) res.setHeader("Content-Encoding", encoding);
    res.writeHead(200, { "Content-Type": file.type, "Content-Length": body.length });
    res.end(req.method === "HEAD" ? undefined : body);
  };
}

/** Reads where the site will be reached. Anything beyond this machine must be https, or passwords would travel in the open. */
export function readAddress(env: Record<string, string | undefined>) {
  const host = env.HOST || "127.0.0.1";
  const origin = (env.ORIGIN ?? "").replace(/\/$/, "");
  if (origin && (!URL.canParse(origin) || new URL(origin).protocol !== "https:" || new URL(origin).origin !== origin)) throw new Error("ORIGIN must be only the https address of the site, such as https://example.com");
  if (!origin && !["127.0.0.1", "localhost", "::1"].includes(host)) throw new Error("Set ORIGIN to the site's https address before opening it to other machines.");
  const port = Number(env.PORT || 5180);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a number from 1 to 65535.");
  return { host, port, origin };
}
