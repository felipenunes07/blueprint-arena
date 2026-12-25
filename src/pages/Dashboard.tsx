import { ArrowRight, LogOut, Search, Trash2, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { api, DEMO, messageOf, useAuth } from "../api.ts";
import { Feedback } from "../feedback.tsx";
import { findProblem, PROBLEMS } from "../shared/library.ts";
import { Header } from "../ui.tsx";

type Design = { id: number; problemId: number; score: number | null; updated: number; sample: number };
type Rank = { rank: number; points: number; solved: number; you: number };

export function Dashboard() {
  const { user, setUser } = useAuth();
  const [designs, setDesigns] = useState<Design[]>();
  const [ranks, setRanks] = useState<Rank[]>();
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const load = () => Promise.all([api<Design[]>("GET", "/designs").then(setDesigns), DEMO ? null : api<Rank[]>("GET", "/leaderboard").then(setRanks)]).catch((e) => setError(messageOf(e)));
  useEffect(() => { void load(); }, []);
  // Opening a sample solution isn't solving the problem.
  const own = (designs ?? []).filter((d) => !d.sample);
  const scored = own.flatMap((d) => (d.score === null ? [] : [d.score]));
  const solved = new Set(own.filter((d) => d.score === 100).map((d) => d.problemId)).size;

  const titleOf = (d: Design) => findProblem(d.problemId)?.title ?? "";
  const shown = (designs ?? []).filter((d) => titleOf(d).toLowerCase().includes(query.trim().toLowerCase()));

  async function signOut() {
    try { await api("POST", "/sign-out"); setUser(null); } catch (e) { setError(messageOf(e)); }
  }
  async function remove(d: Design) {
    if (!confirm(`Delete this design for "${titleOf(d)}"? You can't undo this.`)) return;
    try { await api("DELETE", `/designs/${d.id}`); await load(); } catch (e) { setError(messageOf(e)); }
  }
  return (
    <>
      <Header eyebrow={user?.email} title="Dashboard">
        <Link href="/problems" className="btn solid small">New design</Link>
        {!DEMO && <><Feedback />
        <button className="btn ghost" onClick={signOut}><LogOut size={14} /> Sign out</button></>}
      </Header>
      <main className="page medium">
        {error && <p className="error dark" role="alert">{error}</p>}
        {designs && (
          <>
            <div className="tiles">
              <div><small>Designs</small><b>{designs.length}</b></div>
              <div><small>Average score</small><b>{scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : "–"}</b></div>
              <div><small>Problems solved</small><b>{solved} of {PROBLEMS.length}</b></div>
            </div>
            <div className={DEMO ? "dash single" : "dash"}>
            <section>
            <div className="dash-head"><h2>Your designs</h2><small role="status">{shown.length === designs.length ? `${designs.length} total` : `${shown.length} of ${designs.length}`}</small></div>
            {designs.length > 0 && <label className="search"><Search size={14} /><input type="search" aria-label="Search your designs" placeholder="Search by problem title…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
            {designs.length > 0 && !shown.length && <div className="notice"><p>No designs match that search.</p><button className="btn outline" onClick={() => setQuery("")}>Clear search</button></div>}
            {designs.length === 0 && <div className="panel notice"><p>You haven't started a design yet.</p><Link href="/problems/1" className="btn solid">Try the URL shortener</Link></div>}
            <div className="rows">
              {shown.map((d) => (
                <div key={d.id} className="row design">
                  <Link href={`/design/${d.id}`}><span className="row-text"><h3>{titleOf(d)}</h3><p>Edited {new Date(d.updated * 1000).toLocaleString()}</p></span>
                    <span className="mono">{d.sample ? "Sample" : d.score === null ? "Not checked" : `${d.score}/100`}</span><ArrowRight size={16} /></Link>
                  <button className="icon-btn" onClick={() => remove(d)} aria-label="Delete design"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            </section>
            {!DEMO && <section>
              <div className="dash-head"><h2>Leaderboard</h2><Trophy size={16} color="#fbbf24" aria-hidden="true" /></div>
              <ol className="ranks">
                {ranks?.map((r, i) => (
                  <li key={i} className={r.you ? "you" : ""}><b>{r.rank}</b><span>{r.you ? "You" : "Anonymous"}<small>{r.solved} solved</small></span><strong>{r.points} <small>pts</small></strong></li>
                ))}
                {ranks && !ranks.some((r) => r.you) && <li className="hint">Check a design of your own to join the ranking.</li>}
              </ol>
              <p className="ranks-note">Points add up your score on each problem. Sample solutions don't count.</p>
            </section>}
            </div>
          </>
        )}
      </main>
    </>
  );
}
