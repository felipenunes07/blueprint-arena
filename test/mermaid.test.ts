import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSolution, PROBLEMS } from "../src/shared/library.ts";
import { mergeDrawing, parseMermaid, toMermaid } from "../src/shared/mermaid.ts";

const read = (...lines: string[]) => {
  const { graph, warnings } = parseMermaid(["flowchart LR", ...lines].join("\n"));
  return { types: Object.fromEntries(graph.nodes.map((n) => [n.id, n.type])), links: graph.edges.map((e) => `${e.source}>${e.target}`), graph, warnings };
};

test("every sample solution survives a trip through Mermaid", () => {
  for (const p of PROBLEMS) {
    const drawing = parseSolution(p.solution);
    const { graph, warnings } = parseMermaid(toMermaid(drawing));
    assert.deepEqual(warnings, [], p.title);
    assert.deepEqual(mergeDrawing(drawing, graph, () => "new"), drawing, p.title);
  }
});
test("arrow styles, labels, chains and groups of parts", () => {
  assert.deepEqual(read("a-->b", "b -- reads --> c", "c -->|writes| d", "d -.-> e ==> f", "f --- g; g --text--> h", "h -. later .-> i", "i == big ==> j").links,
    ["a>b", "b>c", "c>d", "d>e", "e>f", "f>g", "g>h", "h>i", "i>j"]);
  assert.deepEqual(read("a & b --> c & d").links, ["a>c", "a>d", "b>c", "b>d"]);
  assert.deepEqual(read("a <--> b", "b ~~~ c", "a --> a", "a --> b").links, ["a>b", "b>a"]);
  assert.deepEqual(read("api-1 --> user.db", "e1 e2@--> e3").links, ["api-1>user.db", "e1>e3"]);
});
test("shapes and names become components, with the original name as a note", () => {
  const { types, graph, warnings } = read(
    'u((Users)) --> g["API Gateway (v2)"]', "g --> o[Order Service x3]", "o --> p[(Orders)]", "o --> r[(Redis)]", "o --> k{{Kafka}}", "k --> w([Email worker])",
    "o --> m[(MongoDB)]", "w --> s[/S3 bucket/]", 'q@{ shape: cyl, label: "Billing" }', "o --> q:::hot", 'a["Load<br/>Balancer"]', "ud[User Service]");
  assert.deepEqual(types, { u: "client", g: "gateway", o: "app", p: "sql", r: "cache", k: "kafka", w: "worker", m: "nosql", s: "store", q: "sql", a: "lb", ud: "app" });
  const order = graph.nodes.find((n) => n.id === "o")!;
  assert.deepEqual([order.replicas, order.note], [3, "Order Service"]);
  assert.equal(graph.nodes.find((n) => n.id === "a")!.note, "");
  assert.deepEqual(warnings, []);
});
test("styling, comments, groups and code fences are skipped", () => {
  const code = ["```mermaid", "---", "title: Shop", "---", "%% a comment", "graph TD", "subgraph edge [The edge]", "  direction LR", "  a[Client] --> b[CDN] %% why", "end", "classDef hot fill:#f00", "class a hot", "style b fill:#fff", "c[SQL] --> edge", "```"].join("\r\n");
  const { graph, warnings } = parseMermaid(code);
  assert.deepEqual(graph.nodes.map((n) => n.type), ["client", "cdn", "sql"]);
  assert.equal(graph.edges.length, 1);
  assert.match(warnings.join(), /edge/);
});
test("says what it guessed and where it got stuck", () => {
  assert.match(read("x[Flux Capacitor] --> y[constructor]").warnings.join(), /App Servers: Flux Capacitor, constructor/);
  const { graph, warnings } = read("x[Worker x900]");
  assert.equal(graph.nodes[0]!.replicas, 50);
  assert.equal(warnings.length, 1);
  assert.throws(() => parseMermaid("sequenceDiagram\nA->>B: hi"), /Line 1: this is a sequenceDiagram/);
  assert.throws(() => parseMermaid(""), /start with/);
  assert.throws(() => parseMermaid("flowchart LR"), /no parts/);
  assert.throws(() => read("a --> b", "a[Open --> b"), /Line 3: .*never closed/);
  assert.throws(() => read("a -->"), /Line 2: something is missing/);
  assert.throws(() => read("a b"), /Line 2: expected an arrow/);
  assert.throws(() => read(...Array.from({ length: 201 }, (_, i) => `p${i}`)), /up to 200 parts/);
});
test("dense and looping drawings are laid out quickly without overlaps", () => {
  const lines = Array.from({ length: 30 }, (_, i) => Array.from({ length: 30 }, (_, j) => j > i ? `p${i} --> p${j}` : "")).flat().filter(Boolean);
  const { graph } = read(...lines, "p29 --> p0");
  assert.equal(new Set(graph.nodes.map((n) => `${n.x},${n.y}`)).size, 30);
});
test("editing a drawing's own code keeps places and notes, and new parts cover nothing", () => {
  const current = { nodes: [{ id: "A", type: "client" as const, x: 5, y: 7, replicas: 1, note: "" }, { id: "B", type: "app" as const, x: 400, y: 90, replicas: 2, note: "Orders" }], edges: [{ source: "A", target: "B" }] };
  let count = 0;
  const { graph } = parseMermaid(`${toMermaid(current)}\n n2 --> c[Cache]\n n2 --> d[(Users)]`);
  const merged = mergeDrawing(current, graph, () => `new${++count}`);
  assert.deepEqual(merged.nodes.slice(0, 2), current.nodes);
  assert.deepEqual(merged.edges.slice(1), [{ source: "B", target: "new1" }, { source: "B", target: "new2" }]);
  merged.nodes.forEach((a, i) => merged.nodes.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= 180 || Math.abs(a.y - b.y) >= 100)));
  const swapped = mergeDrawing(current, parseMermaid("flowchart LR\nn1[Client] --> n2[Worker]").graph, () => "W");
  assert.deepEqual(swapped.nodes[1], { id: "W", type: "worker", x: 400, y: 90, replicas: 1, note: "" });
});
