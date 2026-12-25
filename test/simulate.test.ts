import assert from "node:assert/strict";
import { test } from "node:test";
import { CALM, CHAOS, type ChaosId, type Failures } from "../src/shared/chaos.ts";
import { COMPONENTS, type ComponentType } from "../src/shared/problems.ts";
import type { Graph } from "../src/shared/score.ts";
import { simulate, type Tick } from "../src/shared/simulate.ts";

/** design("client>app>sql", { app: 2 }): ids are the type plus an optional number, like app2. */
function design(paths: string, replicas: Record<string, number> = {}): Graph {
  const chains = paths.split(" ").map((p) => p.split(">"));
  return {
    nodes: [...new Set(chains.flat())].map((id) => ({ id, type: id.replace(/\d/, "") as ComponentType, x: 0, y: 0, replicas: replicas[id] ?? 1, note: "" })),
    edges: chains.flatMap((c) => c.slice(1).map((target, i) => ({ source: c[i]!, target }))),
  };
}
function run(graph: Graph, rps: number, reads = 0.9, failures: Partial<Failures> = {}, seconds = 20): Tick {
  let tick: Tick | null = null;
  for (let i = 0; i < seconds; i++) tick = simulate(graph, { rps, reads, failures: { ...CALM, ...failures } }, tick);
  return tick!;
}
const near = (actual: number, expected: number, slack = 0.001) => assert.ok(Math.abs(actual - expected) <= slack, `${actual} is not about ${expected}`);

test("an overloaded server drops the excess and replicas fix it", () => {
  const one = run(design("client>app>sql"), 1500);
  assert.equal(one.nodes.app!.status, "overloaded");
  assert.equal(one.bottleneck, "app");
  near(one.served, 1000, 0.01);
  const two = run(design("client>app>sql", { app: 2 }), 1500);
  near(two.errorRate, 0);
  assert.ok(two.latency < one.latency);
});
test("a cache takes reads off the database, and losing it sends them back", () => {
  const g = design("client>app>cache app>sql", { app: 4 });
  const warm = run(g, 1000);
  near(warm.hitRate!, 0.9);
  near(warm.nodes.sql!.rps, warm.offered * 0.19, 0.01);
  for (const failure of [{ events: ["stampede" as const] }, { down: ["cache"] }]) {
    const broken = run(g, 1000, 0.9, failure);
    near(broken.nodes.sql!.rps, broken.offered, 0.01);
    near(broken.errorRate, 0);
  }
});
test("traffic moves to a healthy twin, and fails when none is left", () => {
  const g = design("client>lb>app lb>app2");
  near(run(g, 600).nodes.app!.rps, run(g, 600).offered / 2, 0.01);
  near(run(g, 600, 0.9, { down: ["app"] }).errorRate, 0);
  near(run(g, 600, 0.9, { down: ["app", "app2"] }).errorRate, 1);
});
test("a queue absorbs writes its workers can't keep up with, then drains", () => {
  const g = design("client>app>queue>worker", { app: 4 });
  const busy = run(g, 2000, 0);
  near(busy.errorRate, 0);
  near(busy.nodes.worker!.rps, 800, 0.01);
  assert.equal(busy.nodes.queue!.status, "queueing");
  const later = simulate(g, { rps: 0, reads: 0, failures: CALM }, busy);
  near(later.nodes.queue!.backlog, busy.nodes.queue!.backlog - 800, 0.01);
});
test("a CDN serves most reads but passes every write", () => {
  const t = run(design("client>cdn>app"), 1000, 0.5);
  near(t.nodes.app!.rps, t.offered * 0.6, 0.01);
});
test("spikes, slow networks, loops and empty designs are handled", () => {
  const g = design("client>app>sql");
  near(run(g, 100, 0.9, { events: ["surge"] }).offered, run(g, 100).offered * 3, 0.01);
  near(run(g, 100, 0.9, { events: ["latency"] }).latency, run(g, 100).latency + 200, 0.01);
  const loop = run(design("client>app>sql>app"), 500);
  near(loop.nodes.app!.rps, loop.offered, 0.01);
  for (const value of Object.values(run({ nodes: [], edges: [] }, 100))) assert.ok(typeof value !== "number" || Number.isFinite(value));
});
test("every chaos event hurts the design, and only the chosen target", () => {
  const g = design("client>cdn>store client>lb>app>cache app>sql");
  const calm = run(g, 700);
  near(calm.errorRate, 0);
  for (const id of Object.keys(CHAOS) as ChaosId[]) {
    const hurt = run(g, 700, 0.9, { events: [id], target: "app" });
    const worse = hurt.errorRate > 0.001 || hurt.latency > calm.latency * 1.05 || hurt.nodes.sql!.rps > calm.nodes.sql!.rps * 2;
    assert.ok(worse, `${id} changed nothing`);
    for (const value of [hurt.errorRate, hurt.latency, hurt.served]) assert.ok(Number.isFinite(value) && value >= 0, id);
  }
  near(run(g, 700, 0.9, { events: ["crash"], target: "gone" }).errorRate, 0);
});
test("observability never slows or breaks requests", () => {
  const plain = run(design("client>app>sql"), 700);
  const watched = run(design("client>app>sql app>logs app>metrics"), 700, 0.9, { down: ["logs"] });
  near(watched.latency, plain.latency);
  near(watched.errorRate, 0);
});
test("client replicas bring more traffic", () => {
  near(run(design("client>app", { client: 2 }), 200).offered, run(design("client>app"), 200).offered * 2);
});
test("components have a description and point to real kinds", () => {
  assert.equal(Object.keys(COMPONENTS).length, 45);
  for (const [type, c] of Object.entries(COMPONENTS)) assert.ok(c.about && (!c.as || c.as in COMPONENTS), type);
});
test("a client that isn't connected changes nothing", () => {
  const g = design("client>app>sql");
  const alone = run(g, 700);
  const extra = run({ ...g, nodes: [...g.nodes, { ...g.nodes[0]!, id: "loose" }] }, 700);
  near(extra.offered, alone.offered);
  near(extra.nodes.app!.rps, alone.nodes.app!.rps);
});
