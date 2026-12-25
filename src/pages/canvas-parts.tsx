import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Handle, Position, useReactFlow, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { Bug, CircleCheck, CircleX, Copy, Globe, GraduationCap, Grid2x2, Maximize2, Minimize2, Minus, Network, Play, Plus, Search, Server, Square, StickyNote, X } from "lucide-react";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { CALM, CHAOS, chaosOf, hasVictim, type ChaosId, type Failures } from "../shared/chaos.ts";
import { COMPONENTS, type ComponentType, type Problem } from "../shared/problems.ts";
import { MAX_REPLICAS, type Graph } from "../shared/score.ts";
import { MermaidError, mergeDrawing, parseMermaid, toMermaid } from "../shared/mermaid.ts";
import type { NodeStat, Tick } from "../shared/simulate.ts";

export type Part = Node<{ type: ComponentType; replicas: number; note: string }, "part">;
const TYPES = Object.keys(COMPONENTS) as ComponentType[];
export const short = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const percent = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.1 ? 1 : 0)}%`;

export const LiveContext = createContext<{ stats: Record<string, NodeStat>; bottleneck: string | null; down: string[]; failing: string[] }>({ stats: {}, bottleneck: null, down: [], failing: [] });

export function PartNode({ id, data, selected }: NodeProps<Part>) {
  const { stats, bottleneck, down, failing } = useContext(LiveContext);
  const { updateNodeData } = useReactFlow();
  const [writing, setWriting] = useState(false);
  const c = COMPONENTS[data.type];
  const stat = stats[id];
  const status = down.includes(id) ? "down" : stat?.status;
  const badge = status === "down" ? "Down" : failing.includes(id) ? "Failing" : bottleneck === id ? "Bottleneck" : status === "overloaded" ? "Overloaded" : status === "queueing" ? "Queueing" : "";
  const setReplicas = (replicas: number) => updateNodeData(id, { replicas });
  return (
    <div className={`part ${selected ? "selected" : ""} ${status ?? ""}`} style={{ borderColor: c.color }}>
      <Handle type="target" position={Position.Left} />
      {badge && <span className="part-badge">{badge}</span>}
      <div className="part-head">
        <strong>{c.label}</strong>
        <button className={data.note ? "nodrag noted" : "nodrag"} onClick={() => setWriting(!writing)} aria-expanded={writing} aria-label={`Note on ${c.label}`}><StickyNote size={13} /></button>
      </div>
      <div className="replicas">
        <button className="nodrag" disabled={data.replicas <= 1} onClick={() => setReplicas(data.replicas - 1)} aria-label={`Remove a ${c.label} replica`}><Minus size={12} /></button>
        <span>{data.replicas} rep</span>
        <button className="nodrag" disabled={data.replicas >= MAX_REPLICAS} onClick={() => setReplicas(data.replicas + 1)} aria-label={`Add a ${c.label} replica`}><Plus size={12} /></button>
      </div>
      {stat && status !== "down" && (
        <div className="part-live">
          {c.capacity !== Infinity && <span className="meter"><i style={{ width: `${Math.min(100, stat.util * 100)}%` }} /></span>}
          <small>{short(stat.rps)} rps{c.capacity !== Infinity && ` · ${percent(Math.min(stat.util, 9.99))}`}</small>
          {stat.backlog >= 1 && <small>{short(stat.backlog)} waiting</small>}
        </div>
      )}
      {writing && <textarea className="nodrag nowheel" autoFocus maxLength={500} aria-label={`Note text for ${c.label}`} placeholder="Why is this here?" value={data.note} onChange={(e) => updateNodeData(id, { note: e.target.value })} />}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

/** Labels sit in their own layer, so no other connection is drawn across them. */
export function FlowEdge({ label, markerEnd, ...ends }: EdgeProps) {
  const [path, x, y] = getSmoothStepPath(ends);
  return (
    <>
      <BaseEdge path={path} markerEnd={markerEnd} />
      {label && <EdgeLabelRenderer><span className="edge-label" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}>{label}</span></EdgeLabelRenderer>}
    </>
  );
}

export function Palette(props: { open: boolean; onToggle: () => void; onAdd: (t: ComponentType) => void; onTutorial: () => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const groups = Map.groupBy(TYPES.filter((t) => `${COMPONENTS[t].label} ${COMPONENTS[t].group}`.toLowerCase().includes(q)), (t) => COMPONENTS[t].group);
  return (
    <aside className="float palette" aria-label="Components">
      <button className="float-head" onClick={props.onToggle} aria-expanded={props.open}><Grid2x2 size={13} /> Components {props.open ? <Minimize2 size={13} /> : <Maximize2 size={13} />}</button>
      {props.open && (
        <>
          <button className="tutorial-btn" onClick={props.onTutorial}><GraduationCap size={14} /> Start tutorial</button>
          <label className="search"><Search size={13} /><input type="search" aria-label="Search components" placeholder="Search components…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <div className="palette-list">
            {[...groups].map(([group, types]) => (
              <section key={group}><h3>{group}</h3>
                {types.map((t) => (
                  <button key={t} title={COMPONENTS[t].about} draggable onDragStart={(e) => e.dataTransfer.setData("part", t)} onClick={() => props.onAdd(t)}><Plus size={12} color={COMPONENTS[t].color} />{COMPONENTS[t].label}</button>
                ))}
              </section>
            ))}
            {!groups.size && <p>No component matches.</p>}
          </div>
        </>
      )}
    </aside>
  );
}

export function Rail(props: { side: "left" | "right"; label: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <aside className={`rail ${props.side} ${props.open ? "open" : ""}`} aria-label={props.label}>
      <button className="rail-tab" onClick={props.onToggle} aria-expanded={props.open}>
        <span aria-hidden="true">{(props.side === "left") === props.open ? "‹" : "›"}</span><b>{props.label}</b>
      </button>
      {props.open && <div className="rail-body">{props.children}</div>}
    </aside>
  );
}

const EVENTS = Map.groupBy(Object.keys(CHAOS) as ChaosId[], (id) => chaosOf(id).group);
const GROUP_ICONS: Record<string, typeof Server> = { "Infrastructure failures": Server, "Network chaos": Network, "Application-level chaos": Bug };

export function ChaosPage({ nodes, failures, onChange, live, onRun, beside }: { beside: boolean; nodes: Part[]; failures: Failures; onChange: (f: Failures) => void; live: Tick | undefined; onRun: () => void }) {
  const seen: Record<string, number> = {};
  const parts = nodes.filter((n) => COMPONENTS[n.data.type].capacity !== Infinity).map((n) => {
    const { label } = COMPONENTS[n.data.type];
    const count = (seen[label] = (seen[label] ?? 0) + 1);
    return { id: n.id, name: count > 1 ? `${label} ${count}` : label };
  });
  // The busiest part is the most interesting one to break. It stays the target once an event is on.
  const load = (id: string) => live?.nodes[id]?.util ?? 0;
  const busiest = parts.length ? parts.reduce((a, b) => (load(b.id) > load(a.id) ? b : a)).id : null;
  const target = failures.target ?? busiest;
  const flip = <T,>(all: T[], one: T) => (all.includes(one) ? all.filter((x) => x !== one) : [...all, one]);
  const active = failures.events.length + failures.down.length;
  return (
    <section className={beside ? "chaos shifted" : "chaos"} aria-label="Chaos">
      <div className="chaos-body">
        <p>Break your design on purpose and see if it copes. Some failures hit one target, others hit everything.</p>
        <div className="chaos-bar">
          <button className="btn solid small" onClick={onRun}>{live ? <Square size={13} /> : <Play size={14} />} {live ? "Stop simulation" : "Start simulation"}</button>
          <label>Target <select value={target ?? ""} disabled={!parts.length} onChange={(e) => onChange({ ...failures, target: e.target.value })}>{parts.length ? parts.map((n) => <option key={n.id} value={n.id}>{n.name}</option>) : <option value="">Add components first</option>}</select></label>
          {active > 0 && <button className="btn ghost small" onClick={() => onChange(CALM)}>Turn all off</button>}
          {live && <span className="chaos-live" role="status"><b>{percent(live.errorRate)}</b> errors · <b>{Math.round(live.latency)}</b> ms</span>}
        </div>
        {[...EVENTS].map(([group, ids]) => {
          const Icon = GROUP_ICONS[group] ?? Globe;
          return (
            <section key={group}><h2 className="eyebrow">{group}</h2>
              <div className="chaos-grid">{ids.map((id) => {
                const { label, hint, on } = chaosOf(id);
                const possible = on === "target" ? target !== null : hasVictim(id, nodes.map((n) => n.data));
                return <button key={id} aria-pressed={failures.events.includes(id)} disabled={!possible && !failures.events.includes(id)} onClick={() => onChange({ ...failures, target, events: flip(failures.events, id) })}><b><Icon size={14} /> {label}</b><small>{possible ? hint : "Nothing in this design to hit."}</small></button>;
              })}</div>
            </section>
          );
        })}
        {parts.length > 0 && (
          <section><h2 className="eyebrow">Take parts down</h2>
            <div className="chaos-parts">{parts.map((n) => <button key={n.id} aria-pressed={failures.down.includes(n.id)} onClick={() => onChange({ ...failures, down: flip(failures.down, n.id) })}>{n.name}</button>)}</div>
          </section>
        )}
      </div>
    </section>
  );
}

export function Tutorial({ steps, step, onNext, onClose }: { steps: { title: string; text: string; done?: unknown }[]; step: number; onNext: () => void; onClose: () => void }) {
  const now = steps[step];
  return (
    <aside className="float tutorial" aria-label="Tutorial">
      <div className="tutorial-head"><GraduationCap size={15} /> <b>Guided tutorial</b><button onClick={onClose}>{now ? "Skip" : "Close"}</button></div>
      <div className="steps" aria-hidden="true">{steps.map((s, i) => <i key={s.title} className={i <= step ? "on" : ""} />)}</div>
      <div role="status">
        <small>{now ? `Step ${step + 1} of ${steps.length}` : "Finished"}</small>
        <h2>{now?.title ?? "You've got it"}</h2>
        <p>{now?.text ?? "Now raise the traffic to 10×, or pick a harder problem from the library."}</p>
      </div>
      {now && !now.done && <button className="btn solid small" onClick={onNext}>Next</button>}
    </aside>
  );
}

export function Metrics({ history, problem, running, onClose }: { history: Tick[]; problem: Problem; running: boolean; onClose: () => void }) {
  const last = history.at(-1)!;
  const top = Math.max(1, ...history.map((t) => t.offered));
  const line = (f: (t: Tick) => number) => history.map((t, i) => `${(i / Math.max(1, history.length - 1)) * 200},${38 - (f(t) / top) * 36}`).join(" ");
  const targets = [
    [`Under ${problem.load.latency} ms`, last.latency <= problem.load.latency],
    ["Errors under 1%", last.errorRate < 0.01],
  ] as const;
  return (
    <aside className="float metrics" aria-label="Live metrics">
      <div className="metrics-head"><h2 className="eyebrow">{running ? "Live metrics" : "Last run"} · {last.time}s</h2>{!running && <button onClick={onClose} aria-label="Close metrics"><X size={14} /></button>}</div>
      <dl>
        <div><dt>Incoming</dt><dd>{short(last.offered)} <small>rps</small></dd></div>
        <div><dt>Served</dt><dd>{short(last.served)} <small>rps</small></dd></div>
        <div><dt>Latency</dt><dd>{Math.round(last.latency)} <small>ms</small></dd></div>
        <div><dt>Errors</dt><dd>{percent(last.errorRate)}</dd></div>
        <div><dt>Cache hits</dt><dd>{last.hitRate === null ? "–" : percent(last.hitRate)}</dd></div>
      </dl>
      <svg viewBox="0 0 200 40" preserveAspectRatio="none" role="img" aria-label="Incoming and served requests over the last minute"><polyline points={line((t) => t.offered)} className="in" /><polyline points={line((t) => t.served)} className="out" /></svg>
      <p className="legend"><span className="in">Incoming</span><span className="out">Served</span></p>
      <ul>{targets.map(([label, ok]) => <li key={label} className={ok ? "pass" : "fail"}>{ok ? <CircleCheck size={14} aria-label="Met" /> : <CircleX size={14} aria-label="Missed" />}{label}</li>)}</ul>
    </aside>
  );
}

/** Shows the drawing as code. Typing or pasting starts a draft, which replaces the drawing only when asked. */
export function MermaidPanel({ graph, onDraw }: { graph: Graph; onDraw: (g: Graph) => void }) {
  const code = toMermaid(graph);
  const [draft, setDraft] = useState<string>();
  const [copy, setCopy] = useState<{ text: string; ok: boolean }>();
  const text = draft ?? code;
  const read = useMemo(() => {
    if (draft === undefined) return undefined;
    try { return { ...parseMermaid(draft), error: "" }; } catch (e) {
      if (e instanceof MermaidError) return { error: e.message };
      throw e;
    }
  }, [draft]);
  const parsed = read && "graph" in read ? read : undefined;
  return (
    <aside className="float mermaid" aria-label="Mermaid code">
      <h2 className="eyebrow">Mermaid code</h2>
      <p>Edit this code, or paste a flowchart of your own, to draw it.</p>
      <textarea aria-label="Mermaid code" spellCheck={false} rows={11} maxLength={50_000} value={text} onChange={(e) => setDraft(e.target.value)} aria-invalid={!!read?.error} aria-describedby="mermaid-result" />
      <div id="mermaid-result" role="status">
        {read?.error && <p className="bad">{read.error}</p>}
        {parsed && <p>{count(parsed.graph.nodes.length, "part")}, {count(parsed.graph.edges.length, "arrow")}. Drawing it replaces what's on the board.</p>}
        {parsed?.warnings.map((w) => <p key={w} className="warn">{w}</p>)}
        {copy?.text === text && !copy.ok && <p className="bad">Couldn't copy. Select the code and copy it instead.</p>}
      </div>
      <div className="mermaid-actions">
        {draft === undefined
          ? <button className="btn ghost" onClick={() => navigator.clipboard.writeText(text).then(() => setCopy({ text, ok: true }), () => setCopy({ text, ok: false }))}><Copy size={13} /> {copy?.text === text && copy.ok ? "Copied" : "Copy code"}</button>
          : <><button className="btn solid small" disabled={!parsed} onClick={() => { onDraw(mergeDrawing(graph, parsed!.graph, () => crypto.randomUUID())); setDraft(undefined); }}>Draw this</button>
            <button className="btn ghost" onClick={() => setDraft(undefined)}>Discard</button></>}
      </div>
    </aside>
  );
}
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
