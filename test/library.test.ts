import assert from "node:assert/strict";
import { test } from "node:test";
import { ARTICLES } from "../src/shared/articles.ts";
import { CALM as failures } from "../src/shared/chaos.ts";
import { estimates, parseSolution, PROBLEMS } from "../src/shared/library.ts";
import { COMPONENTS } from "../src/shared/problems.ts";
import { scoreDesign } from "../src/shared/score.ts";
import { simulate, type Tick } from "../src/shared/simulate.ts";


test("the library has 80 distinct, complete problems", () => {
  assert.equal(PROBLEMS.length, 80);
  assert.equal(new Set(PROBLEMS.map((p) => p.title)).size, 80);
  for (const p of PROBLEMS) {
    assert.equal(p.requirements.length, 4, p.title);
    assert.equal(p.considerations.length, 3, p.title);
    for (const t of p.topics) assert.ok(ARTICLES.some((a) => a.slug === t), `${p.title}: no article "${t}"`);
  }
  for (const a of ARTICLES) assert.ok(PROBLEMS.some((p) => p.topics.includes(a.slug)) || a.group === "Start here", `nothing practises "${a.slug}"`);
});

for (const p of PROBLEMS) {
  test(`sample solution works: ${p.title}`, () => {
    const graph = parseSolution(p.solution);
    for (const n of graph.nodes) assert.ok(n.type in COMPONENTS, `unknown part ${n.id}`);
    assert.deepEqual(scoreDesign(p, graph).checks.filter((c) => !c.passed).map((c) => c.label), []);
    assert.ok(scoreDesign(p, parseSolution("client>app>sql")).score < 100, "a bare server and database should not be enough");
    let tick: Tick | null = null;
    for (let i = 0; i < 60; i++) {
      tick = simulate(graph, { rps: p.load.rps, reads: p.load.reads, failures }, tick);
      const strained = Object.entries(tick.nodes).filter(([, n]) => n.status !== "ok").map(([id, n]) => `${id} ${n.status} ${n.util.toFixed(2)}`);
      assert.deepEqual(strained, [], `second ${i + 1}`);
      assert.ok(tick.errorRate < 0.01 && tick.latency <= p.load.latency, `errors ${tick.errorRate}, ${Math.round(tick.latency)} of ${p.load.latency} ms`);
    }
  });
}

test("estimates are worked out from the load", () => {
  const values = estimates({ rps: 1000, reads: 0.9, latency: 100, bytes: 1000 }).map((e) => e.value);
  assert.deepEqual(values, ["86M", "100", "8.6 GB", "3.2 TB"]);
});
