import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HEADERS } from "../server/site.ts";
import { createDemo, type Store } from "../src/demo.ts";
import { findProblem, parseSolution } from "../src/shared/library.ts";

function memory(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>([["another-site-setting", "{}"]]);
  return { data, get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

test("a design is started, saved, checked and deleted without a server", () => {
  const store = memory();
  const demo = createDemo(store) as (m: string, p: string, b?: unknown) => any;
  const { id } = demo("POST", "/designs", { problemId: 1, sample: false });
  assert.deepEqual(demo("GET", `/designs/${id}`).graph.nodes.map((n: any) => n.type), ["client"]);

  const graph = parseSolution(findProblem(1)!.solution);
  assert.equal(demo("PUT", `/designs/${id}`, { graph, check: false }).result, null);
  assert.equal(demo("GET", `/designs/${id}`).score, null);
  assert.equal(demo("PUT", `/designs/${id}`, { graph, check: true }).result.score, 100);
  demo("PUT", `/designs/${id}`, { graph, check: false });

  const again = createDemo(store) as typeof demo;
  assert.deepEqual([again("GET", `/designs/${id}`).score, again("GET", `/designs/${id}`).graph], [100, graph], "still there after a reload");
  const second = again("POST", "/designs", { problemId: 4, sample: true }).id;
  assert.notEqual(second, id);
  assert.equal(again("GET", "/designs").length, 2);
  again("DELETE", `/designs/${id}`);
  assert.deepEqual(again("GET", "/designs").map((d: any) => [d.id, d.sample]), [[second, 1]]);
  assert.throws(() => again("GET", `/designs/${id}`), /isn't in this browser/);
  assert.ok(store.data.has("another-site-setting"));
});
test("damaged entries are skipped and full storage is explained", () => {
  const store = memory();
  store.data.set("blueprint-arena:design:7", "{broken");
  const demo = createDemo(store) as (m: string, p: string, b?: unknown) => any;
  assert.deepEqual(demo("GET", "/designs"), []);
  assert.equal(demo("POST", "/designs", { problemId: 1 }).id, 8);
  store.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => demo("POST", "/designs", { problemId: 1 }), /couldn't save/);
});
test("Vercel sends the same security headers as the server", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.fromEntries(config.headers[0].headers.map((h: any) => [h.key, h.value])), HEADERS);
});
