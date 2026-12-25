import { ArrowRight, BookOpen, CircleCheck, Layers, PenTool, Play, Shield, Users, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { api, DEMO, useAuth } from "../api.ts";
import { ARTICLES } from "../shared/articles.ts";
import { CHAOS } from "../shared/chaos.ts";
import { PROBLEMS } from "../shared/library.ts";
import { BRAND, Corners, Difficulty, Header, number, Tags } from "../ui.tsx";

const PLANS = [
  { tag: "Free", price: "$0", unit: "forever", features: [`All ${PROBLEMS.length} problems and every article`, "Unlimited saved designs", "Blueprint canvas editor", "Instant requirement checks", "Traffic and failure simulation", "Diagrams from Mermaid code"] },
  { tag: "Team", price: "Custom", unit: "", features: ["Everything in Free", "Shared problem library", "Your own interview questions", "Progress for the whole team"] },
];

export function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState<{ users: number; designs: number }>();
  useEffect(() => { if (!DEMO) api<{ users: number; designs: number }>("GET", "/stats").then(setStats, () => {}); }, []);
  const start = user ? "/dashboard" : "/sign-up";
  const first = PROBLEMS[0]!;
  const featured = [1, 15, 3, 4, 5, 12].map((id) => PROBLEMS[id - 1]!);

  return (
    <>
      <Header>
        <Link href="/learn" className="nav-link with-icon"><BookOpen size={15} /> Learn</Link>
        <Link href="/problems" className="nav-link">Problems</Link>
        {!user && <Link href="/sign-in" className="nav-link">Sign in</Link>}
        <Link href={start} className="btn outline framed">{user ? "Dashboard" : "Get started"}<Corners /></Link>
      </Header>
      <main>
        <section className="hero">
          <span className="pill framed">Free to use<Corners /></span>
          <h1>Ace your system design interview</h1>
          <p className="lead">Draw real architectures on a <strong>blueprint canvas</strong>, then send traffic through them and see what breaks.</p>
          {DEMO && <p className="try"><Link href="/try" className="btn solid framed"><Play size={15} /> Try a live design<Corners /></Link><small>No sign-up. Your designs stay in this browser.</small></p>}
          <Link href={`/problems/${first.id}`} className="invite">
            <span className="blink"><i />Easy to start</span>
            <span><strong>Solve your first problem: {first.title}</strong><small>Draw it, check it, see what's missing.</small></span>
            <ArrowRight size={18} />
          </Link>
          <div className="stats">
            <div><Layers size={16} /><span><b>{PROBLEMS.length}</b><small>Problems</small></span></div>
            {DEMO ? <>
              <div><Zap size={16} /><span><b>{Object.keys(CHAOS).length}</b><small>Failures to try</small></span></div>
              <div><BookOpen size={16} /><span><b>{ARTICLES.length}</b><small>Articles</small></span></div>
            </> : <>
            <div><Users size={16} /><span><b>{stats?.users || "New"}</b><small>{stats?.users === 1 ? "Learner" : "Learners"}</small></span></div>
            <div><PenTool size={16} /><span><b>{stats?.designs || "Blank"}</b><small>{stats?.designs ? "Designs started" : "Canvas ready"}</small></span></div>
            </>}
          </div>
        </section>

        <section className="band">
          <div className="inner">
            <div className="section-head">
              <div><p className="eyebrow">// Problem library</p><h2>Start with a real interview question</h2></div>
              <Link href="/problems" className="text-link">View all {PROBLEMS.length} problems <ArrowRight size={14} /></Link>
            </div>
            <div className="rows">
              {featured.map((p) => (
                <Link key={p.id} href={`/problems/${p.id}`} className="row">
                  <span className="row-meta"><Difficulty level={p.difficulty} /><small>{number(p.id)}</small></span>
                  <span className="row-text"><h3>{p.title}</h3><p>{p.summary}</p></span>
                  <span className="row-tags"><Tags tags={p.tags} /><ArrowRight size={16} /></span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {!DEMO && <section className="band">
          <div className="inner center">
            <p className="eyebrow">// Pricing</p>
            <h2>Start free. Upgrade later.</h2>
            <p className="mono">Drawing and checking designs is free. The Team plan isn't open yet.</p>
            <div className="plans">
              {PLANS.map((plan, i) => (
                <article key={plan.tag} className={i === 0 ? "plan featured framed" : "plan"}>
                  <p className="eyebrow">{plan.tag}</p>
                  <p className="price"><b>{plan.price}</b>{plan.unit}</p>
                  {i === 0 ? <Link href={start} className="btn solid">Get started</Link> : <button className="btn outline" disabled>Coming soon</button>}
                  <ul>{plan.features.map((f) => <li key={f}><CircleCheck size={14} />{f}</li>)}</ul>
                  {i === 0 && <Corners />}
                </article>
              ))}
            </div>
          </div>
        </section>}

        <section className="band">
          <div className="cta framed">
            <Shield size={32} />
            <h2>Ready to get serious?</h2>
            <p className="mono">Pick a problem and draw your first design.</p>
            <Link href={start} className="btn solid framed">{user ? "Go to dashboard" : "Start now, it's free"} <ArrowRight size={15} /><Corners /></Link>
            <Corners />
          </div>
        </section>
      </main>
      <footer><strong>{BRAND.first} {BRAND.second}</strong>: practice for system design interviews</footer>
    </>
  );
}
