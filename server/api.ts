import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { findProblem, parseSolution } from "../src/shared/library.ts";
import { COMPONENTS } from "../src/shared/problems.ts";
import { MAX_FEEDBACK } from "../src/shared/limits.ts";
import { MAX_REPLICAS, scoreDesign, type Graph } from "../src/shared/score.ts";

const hashPassword = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const WEEK = 7 * 24 * 3600;
const MAX_BODY = 200_000;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  // Requiring JSON also blocks cross-site form posts.
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Send JSON.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "That design is too large to save.");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch { /* handled below */ }
  throw new HttpError(400, "Invalid request.");
}

function parseGraph(value: unknown): Graph {
  const g = value as Graph;
  if (!Array.isArray(g?.nodes) || !Array.isArray(g?.edges)) throw new HttpError(400, "Invalid design.");
  if (g.nodes.length > 200 || g.edges.length > 500) throw new HttpError(400, "That design has too many parts.");
  const nodes = g.nodes.map((n) => {
    if (typeof n?.id !== "string" || !Object.hasOwn(COMPONENTS, n.type) || !Number.isFinite(n.x) || !Number.isFinite(n.y))
      throw new HttpError(400, "Invalid design.");
    const { replicas = 1, note = "" } = n; // Designs saved before these existed don't have them.
    if (!Number.isInteger(replicas) || replicas < 1 || replicas > MAX_REPLICAS || typeof note !== "string" || note.length > 500)
      throw new HttpError(400, "Invalid design.");
    return { id: n.id, type: n.type, x: n.x, y: n.y, replicas, note };
  });
  const edges = g.edges.map((e) => {
    if (typeof e?.source !== "string" || typeof e.target !== "string") throw new HttpError(400, "Invalid design.");
    return { source: e.source, target: e.target };
  });
  return { nodes, edges };
}

/** `https` means the site is public, behind the hosting company's https proxy. */
export function createApi(dbPath: string, { https = false } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS logins (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS designs (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), problem_id INTEGER NOT NULL,
      graph TEXT NOT NULL, score INTEGER, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), message TEXT NOT NULL, page TEXT NOT NULL, created INTEGER NOT NULL);`);
  // Databases made before sample solutions were tracked don't have this column.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('designs') WHERE name = 'sample'").get()) db.exec("ALTER TABLE designs ADD COLUMN sample INTEGER NOT NULL DEFAULT 0");
  const attempts = new Map<string, { count: number; reset: number }>();

  const now = () => Math.floor(Date.now() / 1000);
  // Browsers accept a "__Host-" cookie only over https and only from this exact address.
  const cookieName = https ? "__Host-sid" : "sid";
  const tokenOf = (req: IncomingMessage) => req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  // The proxy adds the visitor's address last. Anything before it could be made up by the visitor.
  const addressOf = (req: IncomingMessage) => (https && String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)!.trim()) || req.socket.remoteAddress || "";
  const userOf = (req: IncomingMessage) => {
    const token = tokenOf(req);
    if (!token) return undefined;
    return db.prepare("SELECT u.id, u.email FROM logins l JOIN users u ON u.id = l.user_id WHERE l.token = ? AND l.expires > ?")
      .get(sha(token), now()) as { id: number; email: string } | undefined;
  };
  const cookie = (value: string, age: number) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${https ? "; Secure" : ""}`;

  function limit(who: string, most: number) {
    if (attempts.size > 10_000) for (const [key, { reset }] of attempts) if (reset <= now()) attempts.delete(key);
    const entry = attempts.get(who);
    if (entry && entry.reset > now()) {
      if (++entry.count > most) throw new HttpError(429, "Too many attempts. Try again in a few minutes.");
    } else attempts.set(who, { count: 1, reset: now() + 300 });
  }

  async function route(req: IncomingMessage, res: ServerResponse, path: string): Promise<unknown> {
    const key = `${req.method} ${path}`;

    if (key === "GET /api/me") return { user: userOf(req) ?? null };
    if (key === "GET /api/stats") return db.prepare("SELECT (SELECT COUNT(*) FROM users) users, (SELECT COUNT(*) FROM designs) designs").get();

    if (key === "POST /api/sign-up" || key === "POST /api/sign-in") {
      const body = await readJson(req);
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpError(400, "Enter a valid email address.");
      if (password.length > 200) throw new HttpError(400, "That password is too long.");
      limit(`address ${addressOf(req)}`, 50);
      limit(email, 10);
      let id: number;
      if (path === "/api/sign-up") {
        if (password.length < 8) throw new HttpError(400, "Use at least 8 characters for your password.");
        const salt = randomBytes(16);
        const hash = await hashPassword(password, salt, 64);
        const added = db.prepare("INSERT OR IGNORE INTO users (email, salt, hash) VALUES (?, ?, ?)").run(email, salt, hash);
        if (!added.changes) throw new HttpError(409, "That email already has an account. Sign in instead.");
        id = Number(added.lastInsertRowid);
      } else {
        const user = db.prepare("SELECT id, salt, hash FROM users WHERE email = ?").get(email) as { id: number; salt: Uint8Array; hash: Uint8Array } | undefined;
        // Hash even when the account is missing, so timing doesn't reveal who has one.
        const hash = await hashPassword(password, Buffer.from(user?.salt ?? randomBytes(16)), 64);
        if (!user || !timingSafeEqual(hash, user.hash)) throw new HttpError(401, "Email or password is incorrect.");
        id = user.id;
      }
      attempts.delete(email);
      const token = randomBytes(32).toString("hex");
      db.prepare("DELETE FROM logins WHERE expires <= ?").run(now());
      db.prepare("INSERT INTO logins VALUES (?, ?, ?)").run(sha(token), id, now() + WEEK);
      res.setHeader("Set-Cookie", cookie(token, WEEK));
      return { user: { id, email } };
    }

    if (key === "POST /api/sign-out") {
      const token = tokenOf(req);
      if (token) db.prepare("DELETE FROM logins WHERE token = ?").run(sha(token));
      res.setHeader("Set-Cookie", cookie("", 0));
      return {};
    }

    const user = userOf(req);
    if (!user) throw new HttpError(401, "Sign in to continue.");

    if (key === "GET /api/designs")
      return db.prepare("SELECT id, problem_id AS problemId, score, updated, sample FROM designs WHERE user_id = ? ORDER BY updated DESC, id DESC").all(user.id);
    if (key === "GET /api/leaderboard") {
      // One result per problem, the best one. Sample solutions don't count.
      const rows = db.prepare(`WITH best AS (SELECT user_id, problem_id, MAX(score) AS score FROM designs WHERE score > 0 AND sample = 0 GROUP BY user_id, problem_id),
        totals AS (SELECT user_id, SUM(score) AS points, SUM(score = 100) AS solved FROM best GROUP BY user_id),
        ranked AS (SELECT *, RANK() OVER (ORDER BY points DESC, solved DESC) AS rank, ROW_NUMBER() OVER (ORDER BY points DESC, solved DESC, user_id) AS place FROM totals)
        SELECT rank, points, solved, user_id = ? AS you FROM ranked WHERE place <= 10 OR user_id = ? ORDER BY place`).all(user.id, user.id);
      return rows;
    }
    if (key === "POST /api/feedback") {
      const body = await readJson(req);
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const page = typeof body.page === "string" ? body.page.slice(0, 200) : "";
      if (!message) throw new HttpError(400, "Write a message first.");
      if (message.length > MAX_FEEDBACK) throw new HttpError(400, `Keep your message under ${MAX_FEEDBACK} characters.`);
      const { sent } = db.prepare("SELECT COUNT(*) AS sent FROM feedback WHERE user_id = ? AND created > ?").get(user.id, now() - 24 * 3600) as { sent: number };
      if (sent >= 10) throw new HttpError(429, "You've sent 10 messages today. Try again tomorrow.");
      db.prepare("INSERT INTO feedback (user_id, message, page, created) VALUES (?, ?, ?, ?)").run(user.id, message, page, now());
      return {};
    }
    if (key === "POST /api/designs") {
      const body = await readJson(req);
      const sample = body.sample === true;
      const problem = findProblem(Number(body.problemId));
      if (!problem) throw new HttpError(404, "Problem not found.");
      const graph: Graph = sample ? parseSolution(problem.solution) : { nodes: [{ id: "n1", type: "client", x: 80, y: 160, replicas: 1, note: "" }], edges: [] };
      const added = db.prepare("INSERT INTO designs (user_id, problem_id, graph, updated, sample) VALUES (?, ?, ?, ?, ?)").run(user.id, problem.id, JSON.stringify(graph), now(), Number(sample));
      return { id: Number(added.lastInsertRowid) };
    }

    const id = Number(/^\/api\/designs\/(\d+)$/.exec(path)?.[1]);
    const design = id && (db.prepare("SELECT id, problem_id AS problemId, graph, score, sample FROM designs WHERE id = ? AND user_id = ?").get(id, user.id) as
      { id: number; problemId: number; graph: string; score: number | null; sample: number } | undefined);
    if (!design) throw new HttpError(404, "Not found.");
    if (req.method === "GET") return { ...design, graph: parseGraph(JSON.parse(design.graph)) };
    if (req.method === "PUT") {
      const body = await readJson(req);
      const graph = parseGraph(body.graph);
      const result = body.check === true ? scoreDesign(findProblem(design.problemId)!, graph) : null;
      db.prepare("UPDATE designs SET graph = ?, score = COALESCE(?, score), updated = ? WHERE id = ?").run(JSON.stringify(graph), result?.score ?? null, now(), id);
      return { result };
    }
    if (req.method === "DELETE") {
      db.prepare("DELETE FROM designs WHERE id = ?").run(id);
      return {};
    }
    throw new HttpError(405, "Not supported.");
  }

  return {
    close: () => db.close(),
    async handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
      const path = (req.url ?? "/").split("?")[0]!;
      if (!path.startsWith("/api/")) return false;
      let status = 200;
      let body: unknown;
      try {
        body = await route(req, res, path);
      } catch (error) {
        if (error instanceof HttpError) { status = error.status; body = { error: error.message }; }
        else { console.error(error); status = 500; body = { error: "Something went wrong. Try again." }; }
      }
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
      return true;
    },
  };
}
