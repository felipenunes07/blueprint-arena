import { layout } from "./layout.ts";
import { COMPONENTS, type ComponentType } from "./problems.ts";
import { MAX_REPLICAS, type Graph } from "./score.ts";

const MAX_NODES = 200;
const MAX_EDGES = 500;
const MAX_NOTE = 500;

/** Mermaid flowchart text for a drawing. */
export function toMermaid(graph: Graph) {
  const name = new Map(graph.nodes.map((n, i) => [n.id, `n${i + 1}`]));
  return ["flowchart LR",
    ...graph.nodes.map((n) => `  ${name.get(n.id)}["${COMPONENTS[n.type].label}${n.replicas > 1 ? ` x${n.replicas}` : ""}"]`),
    ...graph.edges.filter((e) => name.has(e.source) && name.has(e.target)).map((e) => `  ${name.get(e.source)} --> ${name.get(e.target)}`)].join("\n");
}

const LABELS = new Map((Object.keys(COMPONENTS) as ComponentType[]).flatMap((t) => [[t.toLowerCase(), t], [COMPONENTS[t].label.toLowerCase(), t]] as [string, ComponentType][]));
/** Common names for each component. The first match wins, so narrow names come before broad ones. */
const NAMES: [RegExp, ComponentType][] = [
  [/worker|consumer|processor|transcod/, "worker"],
  [/health.?check/, "health"],
  [/load.?balanc|nginx|haproxy|\b[aen]?lb\b/, "lb"],
  [/\bnat\b/, "nat"], [/\bvpn\b/, "vpn"], [/\bvpc\b/, "vpc"], [/subnet/, "subnet"], [/service mesh|istio|envoy|sidecar/, "mesh"],
  [/ingress/, "ingress"], [/\bdns\b|route ?53/, "dns"], [/\bwaf\b|firewall/, "waf"],
  [/\bcdn\b|cloudfront|cloudflare|akamai|fastly/, "cdn"],
  [/no.?sql|mongo|dynamo|cassandra|scylla|hbase|couch|bigtable|firestore|key.?value/, "nosql"],
  [/vector|embedding|pinecone|weaviate|qdrant|milvus/, "vector"],
  [/\bgeo|quadtree/, "geo"],
  [/warehouse|bigquery|snowflake|redshift|data ?lake|clickhouse/, "warehouse"],
  [/redis|memcache|cache/, "cache"],
  [/kafka/, "kafka"], [/kinesis|event.?stream|event.?hub|pulsar/, "stream"], [/pub.?sub|\bsns\b|event.?bus|\btopic/, "pubsub"], [/queue|rabbit|\bsqs\b|\bfila\b/, "queue"],
  [/\bs3\b|\bblob|bucket|\bgcs\b|minio|(object|file|media|image|video) ?stor/, "store"],
  [/(payment|e-?mail)s? (service|server|api)\b/, "app"],
  [/payment|stripe|paypal|pagamento/, "payment"], [/e-?mail|sendgrid|mailgun|smtp|\bses\b/, "email"], [/notif|\bpush\b/, "notifications"],
  [/schedul|\bcron/, "scheduler"], [/orchestrat/, "orchestrator"], [/\bllm|\bgpt|openai|claude|language model/, "llm"],
  [/\bauth|log-?in\b|identity|\bsso\b/, "auth"], [/search|solr|lucene|algolia/, "search"],
  [/metric|prometheus|grafana|datadog/, "metrics"], [/\blogs?\b|logging|kibana/, "logs"], [/\btrac(e|es|ing)\b|jaeger/, "tracing"], [/alert|pagerduty/, "alerting"], [/analytics/, "analytics"],
  [/gateway|rate.?limit|reverse proxy/, "gateway"], [/lambda|serverless|cloud function/, "serverless"],
  [/sql|postgres|mariadb|oracle|aurora|\brds\b|database|\w*db\b|\bbanco\b/, "sql"],
  [/third.?party|3rd.?party|external|twilio/, "external"],
  [/\b(micro)?services?\b|server|\bapi\b|back.?end|servi[cç]o|servidor/, "app"],
  [/mobile|\bios\b|android|phone|celular/, "mobile"],
  [/client|browser|users?\b|web ?(app|site)|visitor|customer|front.?end|usu[aá]rio/, "client"],
];

export class MermaidError extends Error {
  line: number;
  constructor(line: number, message: string) { super(`Line ${line}: ${message}`); this.line = line; }
}

const clean = (text: string) => text.replace(/<br\s*\/?>/gi, " ").replace(/<\/?[a-z][^>]*>/gi, "").replace(/#quot;/g, "'").replace(/^["`\s]+|["`\s]+$/g, "").replace(/\s+/g, " ");

/** Longest opening first, so `[(` isn't read as `[`. */
const SHAPES: [string, string[]][] = [
  ["(((", [")))"]], ["((", ["))"]], ["([", ["])"]], ["[[", ["]]"]], ["[(", [")]"]], ["[/", ["/]", "\\]"]], ["[\\", ["\\]", "/]"]], ["[", ["]"]],
  ["(", [")"]], ["{{", ["}}"]], ["{", ["}"]], [">", ["]"]],
];
const ID = /[\p{L}\p{N}_]+(?:[-.][\p{L}\p{N}_]+)*/uy;
const LINK = /(?:\w+@)?([<xo]?)(?:-{2,}[->]|={2,}[=>]|-\.+->?|(?:-{2,}|={2,})[xo](?=\s)|(~{3,}))/y;
const LINK_WITH_TEXT = /(?:\w+@)?([<xo]?)(?:--|==|-\.)\s*[^\s>-].*?(?:-{2,}[->xo]|={2,}[=>xo]|\.+->?)/y;
const SKIPPED = /^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr|end)(?=[\s:;]|$)/;

type Named = { text: string; cylinder: boolean };

/** Reads a Mermaid flowchart. Names it can't place become App Servers, and `warnings` says so. */
export function parseMermaid(code: string): { graph: Graph; warnings: string[] } {
  const names = new Map<string, Named>();
  const edges = new Map<string, Graph["edges"][number]>();
  const groups = new Set<string>();
  let started = false;
  let frontmatter = false;

  code.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const fail = (message: string) => { throw new MermaidError(index + 1, message); };
    if (line === "---" && !started) { frontmatter = !frontmatter; return; }
    if (frontmatter || !line || line.startsWith("%%") || line.startsWith("```")) return;
    let at = 0;
    if (!started) {
      const header = /^(?:flowchart(?:-elk)?|graph)(?:\s+(?:TB|TD|BT|LR|RL))?\s*(?:;|$)/i.exec(line);
      if (!header) {
        const other = /^(\w*diagram|gantt|pie|mindmap|timeline|journey|gitGraph|C4\w+|architecture|block|quadrantChart)/i.exec(line);
        return fail(other ? `this is a ${other[1]}. Only flowcharts can become a drawing.` : 'start with "flowchart LR".');
      }
      started = true;
      at = header[0].length;
    }
    const group = /^subgraph\s+([^\s[;]+)/.exec(line);
    if (group) { groups.add(group[1]!); return; }
    if (SKIPPED.test(line) || line === "subgraph") return;

    const space = () => { while (/\s/.test(line[at] ?? "")) at++; };
    const take = (re: RegExp) => { re.lastIndex = at; const m = re.exec(line); if (m) at += m[0].length; return m; };
    const readNode = () => {
      const id = take(ID)?.[0] ?? fail(at < line.length ? `can't read "${line.slice(at, at + 24)}".` : "something is missing after the arrow.")!;
      const known = names.get(id);
      let named: Named | undefined;
      const details = take(/@\{([^}]*)\}/y);
      if (details) {
        const label = /label:\s*(?:"([^"]*)"|'([^']*)'|([^,]+))/.exec(details[1]!);
        named = { text: clean(label?.[1] ?? label?.[2] ?? label?.[3] ?? id), cylinder: /shape:\s*"?(cyl|cylinder|database|db)\b/.test(details[1]!) };
      }
      const shape = SHAPES.find(([open]) => line.startsWith(open, at));
      if (shape) {
        const from = at + shape[0].length;
        // Brackets inside quotes belong to the name.
        const quote = /\s*"[^"]*"/y;
        quote.lastIndex = from;
        const inner = quote.test(line) ? quote.lastIndex : from;
        const ends = shape[1].map((close) => ({ close, i: line.indexOf(close, inner) })).filter((e) => e.i >= 0).sort((a, b) => a.i - b.i)[0];
        if (!ends) return fail(`"${id}${shape[0]}" is never closed with "${shape[1][0]}".`);
        named = { text: clean(line.slice(from, ends.i)) || id, cylinder: shape[0] === "[(" };
        at = ends.i + ends.close.length;
      }
      take(/:::[\w-]+(?:,[\w-]+)*/y);
      if (named || !known) names.set(id, named ?? { text: id, cylinder: false });
      if (names.size > MAX_NODES) fail(`a drawing can have up to ${MAX_NODES} parts.`);
      return id;
    };
    const readGroup = () => {
      const ids = [readNode()];
      for (space(); line[at] === "&"; space()) { at++; space(); ids.push(readNode()); }
      return ids;
    };

    for (space(); at < line.length; space()) {
      if (line[at] === ";") { at++; continue; }
      if (line.startsWith("%%", at)) break;
      let from = readGroup();
      while (at < line.length && line[at] !== ";" && !line.startsWith("%%", at)) {
        const link = take(LINK) ?? take(LINK_WITH_TEXT) ?? fail(`expected an arrow such as --> at "${line.slice(at, at + 24)}".`)!;
        space();
        take(/\|[^|]*\|/y);
        space();
        const to = readGroup();
        if (!link[2]) for (const a of from) for (const b of to) {
          if (a === b) continue;
          edges.set(`${a} ${b}`, { source: a, target: b });
          if (link[1] === "<") edges.set(`${b} ${a}`, { source: b, target: a });
          if (edges.size > MAX_EDGES) fail(`a drawing can have up to ${MAX_EDGES} arrows.`);
        }
        from = to;
      }
    }
  });
  if (!started) throw new MermaidError(1, 'start with "flowchart LR".');

  const warnings: string[] = [];
  const usedGroups = [...groups].filter((g) => names.delete(g));
  if (usedGroups.length) warnings.push(`Arrows to a whole group are left out: ${usedGroups.join(", ")}.`);
  if (!names.size) throw new MermaidError(1, "there are no parts to draw yet.");

  const unknown: string[] = [];
  const links = [...edges.values()].filter((e) => names.has(e.source) && names.has(e.target));
  const spots = layout([...names.keys()], links);
  const nodes = [...names].map(([id, { text, cylinder }]): Graph["nodes"][number] => {
    const count = /^(.*\S)\s+[x×](\d{1,6})$/i.exec(text);
    const name = count ? count[1]! : text;
    const wanted = Math.max(1, Number(count?.[2] ?? 1));
    if (wanted > MAX_REPLICAS) warnings.push(`${name} is limited to ${MAX_REPLICAS} replicas.`);
    const lower = name.toLowerCase();
    const exact = LABELS.get(lower);
    let type = exact ?? NAMES.find(([re]) => re.test(lower))?.[1];
    // A cylinder means a database, whatever it's called: "Users", "Orders".
    if (cylinder && (!type || ["client", "mobile", "app"].includes(type))) type = "sql";
    if (!type) unknown.push(name);
    return { id, type: type ?? "app", ...spots.get(id)!, replicas: Math.min(MAX_REPLICAS, wanted), note: exact ? "" : name.slice(0, MAX_NOTE) };
  });
  if (unknown.length) warnings.push(`Not recognised, so drawn as App Servers: ${unknown.join(", ")}.`);
  return { graph: { nodes, edges: links }, warnings };
}

/**
 * The parsed drawing, ready to replace `current`. Parts that came from `current`'s own code (n1, n2, …)
 * keep their place, and parts that didn't change type also keep their identity and note.
 */
export function mergeDrawing(current: Graph, parsed: Graph, newId: () => string): Graph {
  const before = new Map(current.nodes.map((n, i) => [`n${i + 1}`, n]));
  const kept = parsed.nodes.flatMap((n) => before.get(n.id) ?? []);
  const taken = kept.map(({ x, y }) => ({ x, y }));
  // New parts next to kept ones start one row below, so they never cover anything.
  const floor = kept.length ? Math.max(...kept.map((n) => n.y)) + 140 - Math.min(0, ...parsed.nodes.filter((n) => !before.has(n.id)).map((n) => n.y)) : 0;
  const left = kept.length ? Math.min(...kept.map((n) => n.x)) : 0;
  const ids = new Map<string, string>();
  const nodes = parsed.nodes.map((n) => {
    const old = before.get(n.id);
    const same = old?.type === n.type;
    const id = same ? old.id : newId();
    ids.set(n.id, id);
    const spot = old ?? { x: n.x + left, y: n.y + floor };
    if (!old) {
      while (taken.some((t) => Math.abs(t.x - spot.x) < 180 && Math.abs(t.y - spot.y) < 100)) spot.y += 140;
      taken.push({ x: spot.x, y: spot.y });
    }
    return { id, type: n.type, x: spot.x, y: spot.y, replicas: n.replicas, note: n.note || (same ? old.note : "") };
  });
  return { nodes, edges: parsed.edges.map((e) => ({ source: ids.get(e.source)!, target: ids.get(e.target)! })) };
}
