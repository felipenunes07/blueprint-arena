import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { createApi } from "../server/api.ts";
import { createSite, readAddress } from "../server/site.ts";

const base = mkdtempSync(join(tmpdir(), "arena-site-"));
const dist = join(base, "dist");
mkdirSync(join(dist, "assets"), { recursive: true });
writeFileSync(join(dist, "index.html"), "<h1>home</h1>");
writeFileSync(join(dist, "assets", "app-1.js"), "let a = 1;".repeat(50));
writeFileSync(join(base, "secret.txt"), "secret");

const closers: (() => void)[] = [];
after(() => closers.forEach((c) => c()));
async function open(origin: string) {
  const api = createApi(":memory:", { https: origin !== "" });
  const server = createServer(createSite(dist, api, origin));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  closers.push(() => { server.close(); api.close(); });
  // node:http sends the path untouched, where fetch would tidy up "..".
  return (path: string, { method = "GET", headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = request({ port: (server.address() as AddressInfo).port, host: "127.0.0.1", path, method, headers: body ? { "content-type": "application/json", ...headers } : headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c) => chunks.push(c)).on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject).end(body ? JSON.stringify(body) : undefined);
  });
}
const local = await open("");
const live = await open("https://arena.example");
const account = (email: string) => ({ method: "POST", body: { email, password: "long-enough-pass" } });

test("pages, files and what isn't there", async () => {
  for (const path of ["/", "/design/12", "/learn/caching?x=1"]) assert.equal((await local(path)).body.toString(), "<h1>home</h1>", path);
  assert.equal((await local("/assets/missing.js")).status, 404);
  for (const path of ["/../secret.txt", "/..%2fsecret.txt", "/assets/../../secret.txt", "/..\\secret.txt", "/data/app.db"]) {
    const res = await local(path);
    assert.equal(res.status, 404, path);
    assert.ok(!res.body.includes("secret"));
  }
  assert.equal((await local("/", { method: "POST" })).status, 405);
  assert.equal((await local("/", { method: "HEAD" })).body.length, 0);
  assert.equal((await local("/api/nope")).status, 401);
});
test("compression and caching", async () => {
  const js = await local("/assets/app-1.js", { headers: { "accept-encoding": "gzip, br" } });
  assert.equal(js.headers["content-encoding"], "br");
  assert.equal(brotliDecompressSync(js.body).toString(), "let a = 1;".repeat(50));
  assert.match(js.headers["cache-control"]!, /immutable/);
  const home = await local("/");
  assert.equal(home.headers["cache-control"], "no-cache");
  assert.equal((await local("/", { headers: { "if-none-match": home.headers.etag! } })).status, 304);
});
test("every answer carries the security headers", async () => {
  for (const path of ["/", "/api/me", "/assets/missing.js"]) {
    const { headers } = await live(path);
    assert.match(String(headers["content-security-policy"]), /script-src 'self';.*frame-ancestors 'none'/);
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.ok(headers["strict-transport-security"]);
  }
  assert.equal((await local("/")).headers["strict-transport-security"], undefined);
});
test("the public site moves http to https and uses a secure cookie", async () => {
  const moved = await live("/learn?a=1", { headers: { "x-forwarded-proto": "http" } });
  assert.deepEqual([moved.status, moved.headers.location], [308, "https://arena.example/learn?a=1"]);

  const [cookie] = (await live("/api/sign-up", account("ana@example.test"))).headers["set-cookie"]!;
  assert.match(cookie!, /^__Host-sid=\w+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
  const value = cookie!.split(";")[0]!;
  const me = async (cookie: string) => JSON.parse((await live("/api/me", { headers: { cookie } })).body.toString()).user?.email ?? null;
  assert.equal(await me(`other=1; ${value}`), "ana@example.test");
  assert.equal(await me(value.replace("__Host-", "")), null, "the plain name isn't accepted on the public site");
  assert.match((await live("/api/sign-out", { method: "POST", headers: { cookie: value } })).headers["set-cookie"]![0]!, /Max-Age=0; Secure$/);
  assert.equal(await me(value), null);

  assert.ok(!/Secure/.test((await local("/api/sign-up", account("ana@example.test"))).headers["set-cookie"]![0]!));
});
test("one address can't try endless accounts, even with made-up headers", async () => {
  const from = (i: number, address: string) => live("/api/sign-in", { ...account(`bad`), headers: { "x-forwarded-for": `10.0.0.${i}, ${address}` } }).then((r) => r.status);
  const tryAs = (i: number, address: string) => live("/api/sign-in", { method: "POST", body: { email: `p${i}@example.test`, password: "x" }, headers: { "x-forwarded-for": `10.0.0.${i}, ${address}` } }).then((r) => r.status);
  assert.equal(await from(1, "9.9.9.9"), 400);
  const answers = await Promise.all(Array.from({ length: 51 }, (_, i) => tryAs(i, "1.2.3.4")));
  assert.equal(answers.filter((s) => s === 401).length, 50);
  assert.equal(answers.filter((s) => s === 429).length, 1);
  assert.equal(await tryAs(99, "5.6.7.8"), 401);
});
test("the address settings refuse to go public without https", () => {
  assert.deepEqual(readAddress({}), { host: "127.0.0.1", port: 5180, origin: "" });
  assert.deepEqual(readAddress({ HOST: "0.0.0.0", PORT: "8080", ORIGIN: "https://arena.example/" }), { host: "0.0.0.0", port: 8080, origin: "https://arena.example" });
  for (const env of [{ HOST: "0.0.0.0" }, { ORIGIN: "http://arena.example" }, { ORIGIN: "arena.example" }, { ORIGIN: "https://arena.example/app" }, { PORT: "abc" }]) assert.throws(() => readAddress(env), JSON.stringify(env));
  assert.throws(() => createSite(join(base, "nothing"), { handle: async () => false }, ""), /npm run build/);
});
