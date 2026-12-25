import { addEdge, Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useEdgesState, useNodesInitialized, useNodesState, useReactFlow, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ChevronDown, ChevronUp, CircleCheck, CircleX, Play, Square, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { api, DEMO, messageOf } from "../api.ts";
import { Feedback } from "../feedback.tsx";
import { findArticle } from "../shared/articles.ts";
import { findProblem } from "../shared/library.ts";
import { CALM, troubles } from "../shared/chaos.ts";
import { COMPONENTS, type ComponentType, type Problem } from "../shared/problems.ts";
import { connects, type Graph, type Result } from "../shared/score.ts";
import { simulate, type Tick } from "../shared/simulate.ts";
import { Header } from "../ui.tsx";
import { ChaosPage, FlowEdge, LiveContext, Metrics, Palette, PartNode, MermaidPanel, Rail, short, Tutorial, type Part } from "./canvas-parts.tsx";
import "./canvas.css";

const arrow = { type: "flow", markerEnd: { type: MarkerType.ArrowClosed, color: "#dbeafe" } };
const nodeTypes = { part: PartNode };
const edgeTypes = { flow: FlowEdge };
const has = (g: Graph, from: ComponentType, to: ComponentType) => connects(g, { from: [from], to: [to] });

type Progress = { graph: Graph; live: Tick | undefined; events: number; score: number | null };
/** A step without `done` waits for the Next button. */
const TUTORIAL: { title: string; text: string; done?: (p: Progress) => boolean }[] = [
  { title: "Build your first system", text: "You'll start with three parts, send traffic through them, find what breaks and fix it. It takes about five minutes." },
  { title: "Where requests start", text: "Click Client in the component list. It stands for the people using your product.", done: ({ graph }) => graph.nodes.some((n) => n.type === "client" || n.type === "mobile") },
  { title: "Something to answer them", text: "Add an App Server. Then drag from the Client's right dot to the App Server's left dot.", done: ({ graph }) => has(graph, "client", "app") },
  { title: "Somewhere to keep data", text: "Add a SQL Database and connect the App Server to it.", done: ({ graph }) => has(graph, "app", "sql") },
  { title: "Send traffic", text: "Press Start and watch the numbers on each part for a few seconds.", done: ({ live }) => !!live && live.time >= 8 },
  { title: "Add more servers", text: "Raise the traffic to 3×, then use + on the App Server until it stops turning red.", done: ({ graph, live }) => graph.nodes.some((n) => n.type === "app" && n.replicas > 1 && live?.nodes[n.id]?.status !== "overloaded") && !!live && live.time >= 8 },
  { title: "Spare the database", text: "Add a Cache and connect the App Server to it. The database gets far fewer reads.", done: ({ graph }) => has(graph, "app", "cache") },
  { title: "Share the work", text: "Add a Load Balancer. Connect the Client to it, and connect it to the App Server.", done: ({ graph }) => has(graph, "client", "lb") && has(graph, "lb", "app") },
  { title: "Break something", text: "Open the Chaos tab and turn on Cache Stampede. Go back to the canvas and see where the reads go.", done: ({ events }) => events > 0 },
  { title: "Recover", text: "Turn the failure off in the Chaos tab and watch the numbers settle.", done: ({ events }) => events === 0 },
  { title: "Check your design", text: "Open Review on the right and press Check design. It tells you what this problem still needs.", done: ({ score }) => score !== null },
];

function Slider(props: { label: string; value: number; min: number; max: number; step: number; text: string; note?: string; onChange: (v: number) => void }) {
  const fill = `${((props.value - props.min) / (props.max - props.min)) * 100}%`;
  return <label className="slider"><span>{props.label}<b>{props.text}</b></span><input type="range" min={props.min} max={props.max} step={props.step} value={props.value} aria-valuetext={props.text} style={{ "--fill": fill } as CSSProperties} onChange={(e) => props.onChange(Number(e.target.value))} />{props.note && <small>{props.note}</small>}</label>;
}

const toNodes = (graph: Graph) => graph.nodes.map(({ x, y, id, ...data }): Part => ({ id, type: "part", position: { x, y }, data }));
const toEdges = (graph: Graph) => graph.edges.map((e): Edge => ({ ...e, ...arrow, id: `${e.source}-${e.target}` }));

function Editor({ id, problem, initial, initialScore, sample }: { sample: boolean; id: number; problem: Problem; initial: Graph; initialScore: number | null }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Part>(toNodes(initial));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(toEdges(initial));
  const [status, setStatus] = useState("Saved");
  const [score, setScore] = useState(initialScore);
  const [result, setResult] = useState<Result>();
  const [checking, setChecking] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const [paletteOpen, setPaletteOpen] = useState(() => matchMedia("(min-width: 721px)").matches);
  // Pixels. Leaves room for the panels that float over the board.
  const fitOptions = { maxZoom: 1, padding: { top: 70, right: 24, bottom: 70, left: paletteOpen ? 290 : 24 } };
  // Fit once. Asking before the parts are measured and the board is ready does nothing.
  const ready = useNodesInitialized() && flow.viewportInitialized;
  const fitted = useRef(false);
  useEffect(() => {
    if (!ready || fitted.current) return;
    fitted.current = true;
    requestAnimationFrame(() => void flow.fitView(fitOptions));
  }, [ready]);

  const [tab, setTab] = useState<"canvas" | "chaos" | "mermaid">("canvas");
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [step, setStep] = useState<number>();

  const graph: Graph = {
    nodes: nodes.map((n) => ({ id: n.id, type: n.data.type, x: Math.round(n.position.x), y: Math.round(n.position.y), replicas: n.data.replicas, note: n.data.note })),
    edges: edges.map((e) => ({ source: e.source, target: e.target })),
  };
  const current = JSON.stringify(graph);
  const saved = useRef(current);
  // Saves run one at a time, so an older drawing can never overwrite a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  function save(body: string, check: boolean) {
    const run = queue.current.then(async () => {
      const r = await api<{ result: Result | null }>("PUT", `/designs/${id}`, { graph: JSON.parse(body), check });
      saved.current = body;
      return r.result;
    });
    queue.current = run.catch(() => {});
    return run;
  }
  useEffect(() => {
    if (current === saved.current) return;
    setStatus("Saving…");
    const timer = setTimeout(() => save(current, false).then(() => setStatus("Saved"), (e) => setStatus(messageOf(e))), 600);
    return () => clearTimeout(timer);
  }, [current]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (current !== saved.current) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [current]);
  // Leaving through an in-app link skips the timer above, so save what's pending.
  const latest = useRef(current);
  latest.current = current;
  useEffect(() => () => { if (latest.current !== saved.current) void save(latest.current, false).catch(() => {}); }, []);

  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<Tick[]>([]);
  const [speed, setSpeed] = useState(1);
  const [traffic, setTraffic] = useState(1);
  const [reads, setReads] = useState(problem.load.reads);
  const [failures, setFailures] = useState(CALM);
  const [notice, setNotice] = useState("");
  const live = running ? history.at(-1) : undefined;
  // The timer reads the newest drawing and settings, so changes apply while it runs.
  const inputs = useRef({ graph, options: { rps: problem.load.rps * traffic, reads, failures } });
  inputs.current = { graph, options: { rps: problem.load.rps * traffic, reads, failures } };
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const { graph, options } = inputs.current;
      setHistory((h) => [...h.slice(-59), simulate(graph, options, h.at(-1) ?? null)]);
    }, 1000 / speed);
    return () => clearInterval(timer);
  }, [running, speed]);
  function toggleRun() {
    if (running) return setRunning(false);
    if (!has(graph, "client", "app")) return setNotice("Connect a Client to an App Server first, so traffic has somewhere to go.");
    setNotice("");
    setHistory([simulate(graph, inputs.current.options, null)]);
    setRunning(true);
  }

  const lastTick = history.at(-1);
  // Panels opening on the right would hide parts, so move the drawing out from under them once.
  const panels = (step !== undefined ? 312 : 0) + (lastTick ? 242 : 0);
  useEffect(() => {
    if (!panels || !matchMedia("(min-width: 1100px)").matches) return;
    const edge = area.current!.getBoundingClientRect().right - 16 - panels;
    const covered = nodes.some((n) => flow.flowToScreenPosition({ x: n.position.x + (n.measured?.width ?? 170), y: 0 }).x > edge);
    if (covered) void flow.fitView({ ...fitOptions, padding: { ...fitOptions.padding, right: panels + 24 } });
  }, [panels]);
  useEffect(() => {
    if (step !== undefined && TUTORIAL[step]?.done?.({ graph, live, events: failures.events.length, score: result?.score ?? null })) setStep(step + 1);
  }, [current, live, step, failures, result]);

  const kinds = graph.nodes.map((n) => `${n.id} ${n.type}`).join();
  const liveValue = useMemo(() => {
    const trouble = graph.nodes.map((n) => ({ id: n.id, ...troubles(n, failures) }));
    return {
      stats: live?.nodes ?? {}, bottleneck: live?.bottleneck ?? null,
      down: trouble.filter((t) => t.down).map((t) => t.id),
      failing: trouble.filter((t) => t.capacity < 1 || t.slow > 1 || t.errors > 0).map((t) => t.id),
    };
  }, [live, failures, kinds]);
  const shownEdges = live ? edges.map((e) => {
    const rps = live.edges[`${e.source}-${e.target}`] ?? 0;
    return { ...e, animated: rps > 0, label: rps > 0 ? `${short(rps)} rps` : undefined };
  }) : edges;
  const picked = { nodes: nodes.filter((n) => n.selected), edges: edges.filter((e) => e.selected) };

  /** First spot on the visible board, right of the component list, that no other part covers. */
  function freeSpot() {
    const box = area.current!.getBoundingClientRect();
    const left = paletteOpen && box.width > 600 ? 330 : 30;
    const columns = Math.max(1, Math.floor((box.width - left - (box.width > 1000 ? panels : 0)) / 240));
    for (let i = 0; ; i++) {
      const spot = flow.screenToFlowPosition({ x: box.left + left + (i % columns) * 240, y: box.top + 90 + Math.floor(i / columns) * 120 });
      if (!nodes.some((n) => Math.abs(n.position.x - spot.x) < 170 && Math.abs(n.position.y - spot.y) < 90)) return spot;
    }
  }
  function add(type: ComponentType, at?: { x: number; y: number }) {
    const position = at ? flow.screenToFlowPosition(at) : freeSpot();
    setNodes((all) => [...all, { id: crypto.randomUUID(), type: "part", position, data: { type, replicas: 1, note: "" } }]);
  }
  async function check() {
    setChecking(true);
    try {
      const r = await save(current, true);
      if (r) { setResult(r); setScore(r.score); }
      setStatus("Saved");
    } catch (e) { setStatus(messageOf(e)); }
    setChecking(false);
  }
  // The board before the last "Draw this", offered back until the new drawing is changed.
  const [undo, setUndo] = useState<{ before: Graph; after: string }>();
  function show(g: Graph) {
    setNodes(toNodes(g));
    setEdges(toEdges(g));
    const stays = (id: string | null) => g.nodes.some((n) => n.id === id);
    setFailures((f) => ({ ...f, down: f.down.filter(stays), target: stays(f.target) ? f.target : null }));
    setTab("canvas"); // The Mermaid panel would cover part of the drawing.
    // Wait for the new parts to be measured.
    const wide = matchMedia("(min-width: 1100px)").matches;
    setTimeout(() => void flow.fitView({ ...fitOptions, padding: { ...fitOptions.padding, right: wide ? panels + 24 : 24 } }), 100);
  }
  const broken = failures.events.length + failures.down.length;

  return (
    <div className="studio">
      <Header width={1600} back="/dashboard" eyebrow="Design session" title={problem.title} badge={sample ? "Sample" : score === 100 ? "Solved" : "In progress"}>
        <span className="mono status" role="status">{status}</span>
        <div className="sim-bar" role="group" aria-label="Simulation">
          <button className={running ? "run stop" : "run"} onClick={toggleRun}>{running ? <Square size={13} /> : <Play size={14} />} {running ? "Stop" : "Start"}</button>
          <Slider label="Speed" value={speed} min={1} max={5} step={1} text={`${speed}×`} onChange={setSpeed} />
          <Slider label="Traffic" value={traffic} min={0.5} max={10} step={0.5} text={`${traffic}×`} onChange={setTraffic} />
          <Slider label="Reads vs writes" value={reads} min={0} max={1} step={0.01} text={`${Math.round(reads * 100)}% read`} note={`${reads >= 0.7 ? "Read-heavy" : reads <= 0.3 ? "Write-heavy" : "Mixed"} · ${Math.round((1 - reads) * 100)}% write`} onChange={setReads} />
        </div>
      </Header>
      <div className="workspace">
        <Rail side="left" label="Problem" open={leftOpen} onToggle={() => setLeftOpen(!leftOpen)}>
          <h2>{problem.title}</h2><p>{problem.summary}</p>
          <h3>Requirements</h3><ul className="dots">{problem.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
          <h3>Think about</h3><ul className="dots">{problem.considerations.map((r) => <li key={r}>{r}</li>)}</ul>
          <h3>Normal load</h3><p>{problem.load.rps.toLocaleString("en-US")} requests per second, {Math.round(problem.load.reads * 100)}% reads. Answer within {problem.load.latency} ms.</p>
          <h3>Read more</h3><ul className="dots">{problem.topics.map(findArticle).map((a) => a && <li key={a.slug}><a href={`/learn/${a.slug}`} target="_blank" rel="noreferrer">{a.title}</a></li>)}</ul>
        </Rail>

        <div className="board" ref={area} onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const t = e.dataTransfer.getData("part"); if (Object.hasOwn(COMPONENTS, t)) add(t as ComponentType, { x: e.clientX, y: e.clientY }); }}>
          <LiveContext value={liveValue}>
            <ReactFlow nodes={nodes} edges={shownEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} elevateEdgesOnSelect={false} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
              onNodesDelete={(gone) => setFailures((f) => ({ ...f, down: f.down.filter((d) => !gone.some((n) => n.id === d)), target: gone.some((n) => n.id === f.target) ? null : f.target }))}
              onConnect={(c) => { if (c.source !== c.target) setEdges((all) => addEdge({ ...c, ...arrow, id: `${c.source}-${c.target}` }, all)); }}
              deleteKeyCode={["Delete", "Backspace"]} minZoom={0.2}>
              <Background gap={40} size={2} color="rgba(255,255,255,.3)" />
              <Controls fitViewOptions={fitOptions} className={paletteOpen ? "beside" : ""} />
              {mapOpen && <MiniMap pannable zoomable nodeColor={(n) => COMPONENTS[(n as Part).data.type].color} />}
            </ReactFlow>
          </LiveContext>

          <Palette open={paletteOpen} onToggle={() => setPaletteOpen(!paletteOpen)} onAdd={add} onTutorial={() => setStep(0)} />
          <div className="segments tabs" role="group" aria-label="View">
            {(["canvas", "chaos", "mermaid"] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}{t === "chaos" && broken > 0 && <span className="count" aria-label={`${broken} active`}>{broken}</span>}</button>)}
          </div>
          {tab === "chaos" && <ChaosPage nodes={nodes} failures={failures} onChange={setFailures} live={live} onRun={toggleRun} beside={step !== undefined} />}
          {step !== undefined && <Tutorial steps={TUTORIAL} step={step} onNext={() => setStep(step + 1)} onClose={() => setStep(undefined)} />}
          {tab !== "chaos" && <div className={step === undefined ? "stack" : "stack shifted"}>
            {tab === "mermaid" && <MermaidPanel graph={graph} onDraw={(g) => { setUndo({ before: graph, after: JSON.stringify(g) }); show(g); }} />}
            {lastTick && <Metrics history={history} problem={problem} running={running} onClose={() => setHistory([])} />}
          </div>}

          <div className="messages">
            {notice && <div className="float message" role="alert">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
            {undo?.after === current && <div className="float message" role="status">Drawing replaced.<button className="undo" onClick={() => { show(undo.before); setUndo(undefined); }}>Undo</button><button onClick={() => setUndo(undefined)} aria-label="Dismiss"><X size={14} /></button></div>}
            {tab !== "chaos" && (picked.nodes.length > 0 || picked.edges.length > 0) && <button className="float delete" onClick={() => void flow.deleteElements(picked)}><Trash2 size={13} /> Delete selected</button>}
          </div>
          {tab !== "chaos" && <button className="float map-btn" onClick={() => setMapOpen(!mapOpen)} aria-expanded={mapOpen}>{mapOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />} Map</button>}
        </div>

        <Rail side="right" label="Review" open={rightOpen} onToggle={() => setRightOpen(!rightOpen)}>
          <h2>Requirement check</h2><p>Scores your drawing against this problem's rules.</p>
          <button className="btn solid small" onClick={check} disabled={checking}>{checking ? "Checking…" : "Check design"}</button>
          {result ? (
            <>
              <p className="score">{result.score}<small>/100</small></p>
              <ul className="checks">{result.checks.map((c) => <li key={c.label} className={c.passed ? "pass" : "fail"}>{c.passed ? <CircleCheck size={16} aria-label="Covered" /> : <CircleX size={16} aria-label="Missing" />}<span>{c.label}{!c.passed && <small>{c.hint}</small>}</span></li>)}</ul>
            </>
          ) : score !== null && <p>Last score: {score}/100</p>}
          {!DEMO && <><h3>Something off?</h3><p>Tell us if a check, a number or this problem looks wrong.</p>
          <Feedback /></>}
        </Rail>
      </div>
    </div>
  );
}

type Design = { problemId: number; graph: Graph; score: number | null; sample: number };

export default function Canvas({ id }: { id: number }) {
  const [design, setDesign] = useState<Design>();
  const [error, setError] = useState("");
  useEffect(() => { api<Design>("GET", `/designs/${id}`).then(setDesign, (e) => setError(messageOf(e))); }, [id]);
  const problem = design && findProblem(design.problemId);
  if (error) return <><Header width={860} back="/dashboard" /><main className="notice"><h1>Couldn't open this design</h1><p>{error}</p><Link href="/dashboard" className="btn solid">Back to dashboard</Link></main></>;
  if (!design || !problem) return null;
  return <ReactFlowProvider><Editor id={id} problem={problem} initial={design.graph} initialScore={design.score} sample={design.sample === 1} /></ReactFlowProvider>;
}
