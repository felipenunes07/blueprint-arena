import { ArrowRight, BookOpen, ChevronRight, CircleCheck, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { api, messageOf, useAuth } from "../api.ts";
import { findArticle } from "../shared/articles.ts";
import { CATEGORIES, estimates, findProblem, PROBLEMS } from "../shared/library.ts";
import { Difficulty, Header, number, Tags } from "../ui.tsx";

const LEVELS = ["all", "easy", "medium", "hard"] as const;

export function ProblemList() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("all");
  const [category, setCategory] = useState("");
  const [solved, setSolved] = useState(new Set<number>());
  useEffect(() => {
    if (user) api<{ problemId: number; score: number | null; sample: number }[]>("GET", "/designs").then((all) => setSolved(new Set(all.filter((d) => d.score === 100 && !d.sample).map((d) => d.problemId))), () => {});
  }, [user]);
  const q = query.trim().toLowerCase();
  const matching = PROBLEMS.filter((p) => (level === "all" || p.difficulty === level) && `${p.title} ${p.summary} ${p.category} ${p.tags.join(" ")}`.toLowerCase().includes(q));
  const shown = matching.filter((p) => !category || p.category === category);
  const chip = (value: string, label: string, count: number) => <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{label} <small>{count}</small></button>;
  return (
    <>
      <Header width={1180} eyebrow="Choose a system to design" title="Problem Library" badge={`${shown.length} shown`}>
        <label className="search"><Search size={14} /><input type="search" aria-label="Search problems" placeholder="Search problems…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <div className="segments" role="group" aria-label="Difficulty">
          {LEVELS.map((l) => <button key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{l}</button>)}
        </div>
        <Link href={user ? "/dashboard" : "/sign-up"} className="btn solid small">{user ? "Dashboard" : "Sign up"}</Link>
      </Header>
      <main className="page">
        <div className="chips" role="group" aria-label="Category">
          {chip("", "All topics", matching.length)}
          {CATEGORIES.map((c) => chip(c, c, matching.filter((p) => p.category === c).length))}
        </div>
        <div className="cards">
          {shown.map((p) => (
            <Link key={p.id} href={`/problems/${p.id}`} className="card">
              <span className="card-top"><Difficulty level={p.difficulty} /><small>{solved.has(p.id) ? <span className="solved"><CircleCheck size={13} /> Solved</span> : number(p.id)}</small></span>
              <h2>{p.title}</h2><p>{p.summary}</p><Tags tags={p.tags} />
            </Link>
          ))}
        </div>
        {!shown.length && <div className="notice"><p>No problems match these filters.</p><button className="btn outline" onClick={() => { setQuery(""); setLevel("all"); setCategory(""); }}>Clear filters</button></div>}
      </main>
    </>
  );
}

export function ProblemDetail({ id }: { id: number }) {
  const problem = findProblem(id);
  const { user } = useAuth();
  const [, go] = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!problem) return <><Header width={860} back="/problems" /><main className="notice"><h1>Problem not found</h1><Link href="/problems" className="btn solid">See all problems</Link></main></>;
  const { load } = problem;

  /** Always makes a new design, so a sample never replaces someone's own drawing. */
  async function start(sample: boolean) {
    if (!user) return go(`/sign-in?next=/problems/${id}`);
    setBusy(true);
    try {
      const design = await api<{ id: number }>("POST", "/designs", { problemId: id, sample });
      go(`/design/${design.id}`);
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  }
  return (
    <>
      <Header width={980} back="/problems" eyebrow={`Problem ${number(id)}`} title="Problem Brief" badge={problem.category}>
        <button className="btn solid small" onClick={() => start(false)} disabled={busy}>{user ? "Start" : "Sign in to start"} <ArrowRight size={14} /></button>
      </Header>
      <main className="page narrow">
        <div className="problem-title"><h1>{problem.title}</h1><Difficulty level={problem.difficulty} /></div>
        <Tags tags={problem.tags} />
        {error && <p className="error dark" role="alert">{error}</p>}
        <section className="panel">
          <p>{problem.summary}</p>
          <h2>Requirements</h2><ul>{problem.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
          <h2>Think about</h2><ul>{problem.considerations.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
        <section className="panel">
          <h2>Rough numbers</h2>
          <p>Expect {load.rps.toLocaleString("en-US")} requests per second, {Math.round(load.reads * 100)}% of them reads. Answer within {load.latency} ms.</p>
          <dl className="estimates">{estimates(load).map((e) => <div key={e.label}><dt>{e.label}</dt><dd>{e.value}</dd><small>{e.how}</small></div>)}</dl>
        </section>
        <section className="panel">
          <h2 className="with-icon"><BookOpen size={17} /> Read before solving</h2>
          <div className="learn-links">
            {problem.topics.map(findArticle).map((a) => a && <Link key={a.slug} href={`/learn/${a.slug}`}><span><strong>{a.title}</strong><small>{a.summary}</small></span><ChevronRight size={16} /></Link>)}
          </div>
        </section>
        <section className="panel">
          <h2>What gets checked</h2><p>Your score is the share of these your drawing covers.</p>
          <ul className="after-text">{problem.checks.map((c) => <li key={c.label}>{c.label}</li>)}</ul>
        </section>
        <section className="panel sample">
          <div><h2>Stuck?</h2><p>Open one drawing that passes every check. It becomes a new design, and yours stay as they are.</p></div>
          <button className="btn ghost" onClick={() => start(true)} disabled={busy}>{user ? "Open a sample solution" : "Sign in to see a sample"}</button>
        </section>
      </main>
    </>
  );
}
