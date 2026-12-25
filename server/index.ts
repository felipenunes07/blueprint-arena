import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { createApi } from "./api.ts";
import { createSite, readAddress } from "./site.ts";

const root = join(import.meta.dirname, "..");
const prod = process.argv.includes("--prod");
const fail = (e: unknown): never => { console.error(e instanceof Error ? e.message : e); process.exit(1); };
const { host, port, origin } = (() => { try { return prod ? readAddress(process.env) : readAddress({ PORT: process.env.PORT }); } catch (e) { return fail(e); } })();

const dataDir = process.env.DATA_DIR ?? join(root, "data");
mkdirSync(dataDir, { recursive: true });
const api = createApi(join(dataDir, "app.db"), { https: origin !== "" });
const server = createServer();

if (prod) {
  try { server.on("request", createSite(join(root, "dist"), api, origin)); } catch (e) { fail(e); }
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({ root, appType: "spa", server: { middlewareMode: true, hmr: { server } } });
  server.on("request", async (req, res) => { if (!(await api.handle(req, res))) vite.middlewares(req, res); });
}
server.on("error", fail);
server.listen(port, host, () => console.log(`Blueprint Arena: ${origin || `http://localhost:${port}`}`));

// Finish what's in progress before stopping, so a restart never cuts off a save.
if (prod) for (const signal of ["SIGTERM", "SIGINT"] as const) process.once(signal, () => {
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => { api.close(); process.exit(0); });
  server.closeIdleConnections();
});
