import { globalTroubles, troubles, type Failures } from "./chaos.ts";
import { COMPONENTS, kindOf, type ComponentType } from "./problems.ts";
import type { Graph } from "./score.ts";

export type Options = { rps: number; reads: number; failures: Failures };
export type NodeStat = { rps: number; util: number; backlog: number; status: "ok" | "hot" | "overloaded" | "queueing" | "down" };
export type Tick = {
  time: number;
  offered: number;
  served: number;
  errorRate: number;
  latency: number;
  hitRate: number | null;
  nodes: Record<string, NodeStat>;
  /** Requests per second on each connection, keyed "source-target". */
  edges: Record<string, number>;
  bottleneck: string | null;
};

const CACHE_HIT = 0.9;
const CDN_HIT = 0.8;
type Node = Graph["nodes"][number];
type Flow = { reads: number; writes: number };

/** Nodes in traffic order. Connections that would close a loop are dropped so traffic can't circle forever. */
function trafficOrder(graph: Graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const targets = new Map<string, Node[]>();
  const order: Node[] = [];
  const state = new Map<string, "open" | "done">();
  const visit = (node: Node) => {
    state.set(node.id, "open");
    const kept = new Set<Node>();
    for (const e of graph.edges) {
      const next = e.source === node.id ? byId.get(e.target) : undefined;
      if (!next || state.get(next.id) === "open") continue;
      kept.add(next);
      if (!state.has(next.id)) visit(next);
    }
    targets.set(node.id, [...kept]);
    state.set(node.id, "done");
    order.unshift(node);
  };
  // Start from clients so the dropped connection in a loop is the one pointing back.
  const clients = graph.nodes.filter((n) => kindOf(n.type) === "client");
  for (const n of [...clients, ...graph.nodes]) if (!state.has(n.id)) visit(n);
  // A client with no connection reaches nothing, so it sends nothing.
  return { order, targets, sources: clients.filter((n) => targets.get(n.id)!.length > 0) };
}

/**
 * Advances the simulation by one second.
 *
 * A component calls every kind of component it points to, and spreads calls across those of the same kind.
 * Caches and CDNs absorb reads, queues take writes and release them as fast as their consumers allow.
 */
export function simulate(graph: Graph, options: Options, previous: Tick | null): Tick {
  const { failures } = options;
  const { order, targets, sources } = trafficOrder(graph);
  const { hop, traffic, cold } = globalTroubles(failures);
  const trouble = new Map(graph.nodes.map((n) => [n.id, troubles(n, failures)]));
  const time = (previous?.time ?? 0) + 1;
  // More replicas of a client mean more people, so they bring more traffic.
  const people = sources.reduce((total, s) => total + s.replicas, 0);
  const offered = options.rps * (sources.length ? people / sources.length : 1) * Math.min(1, time / 8) * (1 + 0.08 * Math.sin(time / 4)) * traffic;
  const isDown = (n: Node) => trouble.get(n.id)!.down;
  const capacity = (n: Node) => (isDown(n) ? 0 : COMPONENTS[n.type].capacity * n.replicas * trouble.get(n.id)!.capacity);
  const sum = (list: Node[], f: (n: Node) => number) => list.reduce((total, n) => total + f(n), 0);

  const flow = new Map<string, Flow>(graph.nodes.map((n) => [n.id, { reads: 0, writes: 0 }]));
  for (const s of sources) flow.set(s.id, { reads: (offered * options.reads * s.replicas) / people, writes: (offered * (1 - options.reads) * s.replicas) / people });

  const nodes: Tick["nodes"] = {};
  const edges: Tick["edges"] = {};
  const own = new Map<string, { ok: number; latency: number }>();
  const calls = new Map<string, { kind: ComponentType; share: number; to: { id: string; weight: number }[] }[]>();
  let hitReads = 0;
  let cacheReads = 0;

  for (const node of order) {
    const { reads, writes } = flow.get(node.id)!;
    const kind = kindOf(node.type);
    const load = reads + writes;
    const cap = capacity(node);
    const accepted = Math.min(load, cap);
    const { errors, slow } = trouble.get(node.id)!;
    const ok = (load ? accepted / load : 1) * (1 - errors);
    const util = kind === "client" || !load ? 0 : cap ? load / cap : 1;
    const consumers = targets.get(node.id)!;
    let out: Flow = { reads: reads * ok, writes: writes * ok };
    let backlog = 0;

    if (kind === "queue") {
      const waiting = accepted + (previous?.nodes[node.id]?.backlog ?? 0);
      const drained = isDown(node) ? 0 : Math.min(waiting, sum(consumers, capacity));
      backlog = waiting - drained;
      out = { reads: 0, writes: drained };
    }
    if (kind === "cdn" && !cold) out.reads *= 1 - CDN_HIT;
    if (kind === "cache" && !cold) out.reads *= 1 - CACHE_HIT;

    const groups = Map.groupBy(consumers, (n) => kindOf(n.type));
    const caches = groups.get("cache") ?? [];
    const hit = caches.length && out.reads && !cold ? CACHE_HIT * Math.min(1, sum(caches, capacity) / out.reads) : 0;
    if (caches.length) { cacheReads += out.reads; hitReads += out.reads * hit; }

    calls.set(node.id, [...groups].map(([target, members]) => {
      let sent = out;
      if (target === "cache") sent = { reads: out.reads, writes: 0 };
      else if (target === "sql" || target === "nosql") sent = { reads: out.reads * (1 - hit), writes: out.writes };
      else if (target === "queue" && kind !== "queue") sent = { reads: 0, writes: out.writes };
      else if (target === "cdn" && groups.size > 1) sent = { reads: out.reads, writes: 0 };
      const alive = members.filter((m) => !isDown(m));
      const pool = alive.length ? alive : members;
      const replicas = sum(pool, (m) => m.replicas);
      const to = pool.map((m) => ({ id: m.id, weight: m.replicas / replicas }));
      for (const { id, weight } of to) {
        const f = flow.get(id)!;
        f.reads += sent.reads * weight;
        f.writes += sent.writes * weight;
        edges[`${node.id}-${id}`] = (sent.reads + sent.writes) * weight;
      }
      return { kind: target, share: accepted ? Math.min(1, (sent.reads + sent.writes) / accepted) : 0, to };
    }));

    own.set(node.id, { ok, latency: (COMPONENTS[node.type].latency * slow) / (1 - Math.min(util, 0.95)) });
    const growing = backlog > (previous?.nodes[node.id]?.backlog ?? 0) + 0.5;
    nodes[node.id] = { rps: load, util, backlog, status: isDown(node) ? "down" : util > 1 ? "overloaded" : growing ? "queueing" : util > 0.8 ? "hot" : "ok" };
  }

  // Walk back from the last component to the clients, adding up what callers wait for.
  const total = new Map<string, { ok: number; latency: number }>();
  for (const node of order.toReversed()) {
    const result = { ...own.get(node.id)! };
    // Callers get their answer as soon as a message is queued.
    if (kindOf(node.type) !== "queue") {
      for (const call of calls.get(node.id)!) {
        if (COMPONENTS[call.kind].passive) continue;
        const parts = call.to.map((t) => ({ ...total.get(t.id)!, weight: t.weight }));
        // A failing cache isn't an error: those reads already went to the database.
        if (call.kind !== "cache") result.ok *= 1 - call.share * (1 - parts.reduce((s, p) => s + p.ok * p.weight, 0));
        result.latency += call.share * (parts.reduce((s, p) => s + p.latency * p.weight, 0) + hop);
      }
    }
    total.set(node.id, result);
  }
  const average = (key: "ok" | "latency") => (sources.length ? sum(sources, (s) => total.get(s.id)![key] * s.replicas) / people : 0);
  const busiest = Object.entries(nodes).filter(([, n]) => n.util > 0.8).sort((a, b) => b[1].util - a[1].util)[0];

  return {
    time, offered, served: offered * average("ok"), errorRate: 1 - average("ok"), latency: average("latency"),
    hitRate: cacheReads ? hitReads / cacheReads : null, nodes, edges, bottleneck: busiest?.[0] ?? null,
  };
}
