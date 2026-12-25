import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { createApi } from "../server/api.ts";
import { PROBLEMS } from "../src/shared/library.ts";
import { scoreDesign, type Graph } from "../src/shared/score.ts";

const node = (type: Graph["nodes"][number]["type"]) => ({ id: type, type, x: 0, y: 0, replicas: 1, note: "" });
const edge = (source: string, target: string) => ({ source, target });
const full: Graph = {
  nodes: [node("client"), node("lb"), node("app"), node("cache"), node("sql")],
  edges: [edge("client", "lb"), edge("lb", "app"), edge("app", "cache"), edge("app", "sql")],
};

test("a complete design scores 100, unconnected parts score 0", () => {
  assert.equal(scoreDesign(PROBLEMS[0]!, full).score, 100);
  assert.equal(scoreDesign(PROBLEMS[0]!, { ...full, edges: [] }).score, 0);
});
test("arrow direction matters and loops end", () => {
  const edges = [edge("lb", "client"), edge("app", "sql"), edge("sql", "app")];
  assert.deepEqual(scoreDesign(PROBLEMS[0]!, { ...full, edges }).checks.map((c) => c.passed), [false, false, true, false]);
});

const api = createApi(":memory:");
const server = createServer((req, res) => void api.handle(req, res));
let base = "";
before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.close(); api.close(); });

const call = async (method: string, path: string, body?: unknown, cookie = "") => {
  const res = await fetch(base + path, { method, headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
};

test("account, design and ownership", async () => {
  const ana = { email: "ana@example.test", password: "correct-horse" };
  assert.equal((await call("POST", "/sign-up", { ...ana, password: "short" })).status, 400);
  const a = await call("POST", "/sign-up", ana);
  assert.equal(a.status, 200);
  assert.equal((await call("POST", "/sign-up", ana)).status, 409);
  assert.equal((await call("POST", "/sign-in", { ...ana, password: "wrong-horse" })).status, 401);
  assert.equal((await call("POST", "/sign-in", { ...ana, email: " ANA@example.test" })).status, 200);
  const b = await call("POST", "/sign-up", { email: "bo@example.test", password: "another-pass" });

  const { id } = (await call("POST", "/designs", { problemId: 1 }, a.cookie)).data;
  const saved = await call("PUT", `/designs/${id}`, { graph: full, check: true }, a.cookie);
  assert.equal(saved.data.result.score, 100);
  assert.deepEqual((await call("GET", `/designs/${id}`, undefined, a.cookie)).data.graph, full);
  assert.equal((await call("PUT", `/designs/${id}`, { graph: { nodes: [{ id: "x", type: "toString", x: 0, y: 0 }], edges: [] } }, a.cookie)).status, 400);

  const old = { nodes: [{ id: "a", type: "app", x: 1, y: 2 }], edges: [] };
  assert.equal((await call("PUT", `/designs/${id}`, { graph: old }, a.cookie)).status, 200);
  assert.equal((await call("GET", `/designs/${id}`, undefined, a.cookie)).data.graph.nodes[0].replicas, 1);
  assert.equal((await call("PUT", `/designs/${id}`, { graph: { nodes: [{ ...old.nodes[0], replicas: 51 }], edges: [] } }, a.cookie)).status, 400);

  assert.equal((await call("GET", `/designs/${id}`, undefined, b.cookie)).status, 404);
  assert.equal((await call("DELETE", `/designs/${id}`, undefined, b.cookie)).status, 404);
  assert.equal((await call("GET", "/designs")).status, 401);

  await call("POST", "/sign-out", undefined, a.cookie);
  assert.equal((await call("GET", "/me", undefined, a.cookie)).data.user, null);
});
test("password guessing is slowed down", async () => {
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await call("POST", "/sign-in", { email: "x@example.test", password: "guess-guess" })).status;
  assert.equal(last, 429);
});
test("the ranking takes the best result per problem and ignores samples", async () => {
  const joinAs = async (name: string) => (await call("POST", "/sign-up", { email: `${name}@example.test`, password: "long-enough-pass" })).cookie;
  const make = async (cookie: string, problemId: number, graph: Graph | null) => {
    const { id } = (await call("POST", "/designs", { problemId, sample: !graph }, cookie)).data;
    const drawing = graph ?? (await call("GET", `/designs/${id}`, undefined, cookie)).data.graph;
    return (await call("PUT", `/designs/${id}`, { graph: drawing, check: true }, cookie)).data.result.score as number;
  };
  const [cy, di, ed] = [await joinAs("cy"), await joinAs("di"), await joinAs("ed")];
  await make(cy, 1, full);
  await make(cy, 1, { ...full, edges: full.edges.slice(0, 2) });
  const second = await make(cy, 2, full);
  assert.equal(await make(di, 1, full), 100);
  assert.equal(await make(ed, 5, null), 100);

  const board = (await call("GET", "/leaderboard", undefined, di)).data as { rank: number; points: number; solved: number; you: number }[];
  assert.equal(board[0]!.points, 100 + second);
  assert.deepEqual(board.filter((r) => r.you).map((r) => [r.points, r.solved]), [[100, 1]]);
  assert.ok(board.every((r) => Object.keys(r).sort().join() === "points,rank,solved,you"), "nothing that identifies a person");
  assert.ok(!((await call("GET", "/leaderboard", undefined, ed)).data as { you: number }[]).some((r) => r.you));
  assert.equal((await call("GET", "/leaderboard")).status, 401);
});
test("a database from before samples were tracked still opens", () => {
  const file = join(mkdtempSync(join(tmpdir(), "arena-")), "old.db");
  const old = new DatabaseSync(file);
  old.exec("CREATE TABLE designs (id INTEGER PRIMARY KEY, user_id INTEGER, problem_id INTEGER, graph TEXT, score INTEGER, updated INTEGER); INSERT INTO designs VALUES (1, 1, 1, '{}', 100, 0)");
  old.close();
  createApi(file).close();
  createApi(file).close();
  const db = new DatabaseSync(file);
  assert.equal((db.prepare("SELECT sample FROM designs").get() as { sample: number }).sample, 0);
  db.close();
});
test("feedback is saved for signed-in people, with limits", async () => {
  const { cookie } = await call("POST", "/sign-up", { email: "fay@example.test", password: "long-enough-pass" });
  const send = async (message: unknown, as = cookie) => (await call("POST", "/feedback", { message, page: "/dashboard" }, as)).status;
  assert.equal(await send("Hello", ""), 401);
  assert.equal(await send("  "), 400);
  assert.equal(await send({ a: 1 }), 400);
  assert.equal(await send("x".repeat(2001)), 400);
  for (let i = 0; i < 10; i++) assert.equal(await send("x".repeat(2000)), 200);
  assert.equal(await send("one more"), 429);
  assert.equal((await call("GET", "/feedback", undefined, cookie)).status, 404, "nobody can read messages through the site");
});
test("the owner's command prints messages without hidden control characters", async () => {
  const dir = mkdtempSync(join(tmpdir(), "arena-"));
  const run = () => execFileSync(process.execPath, ["server/feedback.ts"], { env: { ...process.env, DATA_DIR: dir }, encoding: "utf8" });
  assert.match(run(), /Nenhum recado/);
  createApi(join(dir, "app.db")).close();
  const db = new DatabaseSync(join(dir, "app.db"));
  db.exec("INSERT INTO users VALUES (1, 'gus@example.test', x'00', x'00'); INSERT INTO feedback VALUES (1, 1, 'first', '/a', 0), (2, 1, 'se' || char(27) || '[2Jcond' || char(10) || 'line', '/b', 0)");
  db.close();
  const out = run();
  assert.ok(out.indexOf("cond") < out.indexOf("first"), "newest first");
  assert.ok(!out.includes("\u001b"));
  assert.match(out, /gus@example.test/);
});
