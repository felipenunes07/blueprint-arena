import { ArrowRight, BookOpen, Compass, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { ARTICLES, findArticle } from "../shared/articles.ts";
import { PROBLEMS } from "../shared/library.ts";
import { Difficulty, Header, number, Tags } from "../ui.tsx";

const practice = (slug: string) => (findArticle(slug)?.group === "Start here" ? PROBLEMS.filter((p) => p.category === "Fundamentals") : PROBLEMS.filter((p) => p.topics.includes(slug)));

export function LearnList() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = ARTICLES.filter((a) => `${a.title} ${a.summary} ${a.group} ${a.sections.flat().join(" ")}`.toLowerCase().includes(q));
  return (
    <>
      <Header width={1180} eyebrow="System design concepts" title="Learn" badge={`${shown.length} articles`}>
        <label className="search"><Search size={14} /><input type="search" aria-label="Search articles" placeholder="Search articles…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <Link href="/problems" className="btn solid small">Problems</Link>
      </Header>
      <main className="page">
        {!q && (
          <div className="learn-hero">
            <section className="card">
              <p className="eyebrow with-icon"><BookOpen size={14} /> Learning library</p>
              <h1>Read the idea, then try it on the canvas</h1>
              <p>Short articles on the concepts behind the problems. Each one lists the problems that use it.</p>
              <div className="actions"><Link href="/learn/interview" className="btn solid small">Start here <ArrowRight size={14} /></Link><Link href="/problems" className="btn ghost">Browse problems</Link></div>
            </section>
            <section className="card">
              <h2 className="with-icon"><Compass size={16} /> A good order</h2>
              <ol className="path"><li>Learn how to run the interview.</li><li>Read what your problem builds on.</li><li>Draw it, press Start and break it.</li></ol>
            </section>
          </div>
        )}
        {[...Map.groupBy(shown, (a) => a.group)].map(([group, articles]) => (
          <section key={group}>
            <h2 className="group-title">{group}</h2>
            <div className="cards">
              {articles.map((a) => (
                <Link key={a.slug} href={`/learn/${a.slug}`} className="card short">
                  <h3>{a.title}</h3><p>{a.summary}</p><small>{practice(a.slug).length} {practice(a.slug).length === 1 ? "problem" : "problems"} to practise</small>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {!shown.length && <div className="notice"><p>No articles match that search.</p><button className="btn outline" onClick={() => setQuery("")}>Clear search</button></div>}
      </main>
    </>
  );
}

export function LearnArticle({ slug }: { slug: string }) {
  const article = findArticle(slug);
  if (!article) return <><Header width={860} back="/learn" /><main className="notice"><h1>Article not found</h1><Link href="/learn" className="btn solid">See all articles</Link></main></>;
  const next = ARTICLES[ARTICLES.indexOf(article) + 1];
  return (
    <>
      <Header width={980} back="/learn" eyebrow="Learn" title={article.group} />
      <main className="page narrow">
        <div className="problem-title"><h1>{article.title}</h1></div>
        <p className="lead left">{article.summary}</p>
        <article className="panel prose">{article.sections.map(([heading, text]) => <section key={heading}><h2>{heading}</h2><p>{text}</p></section>)}</article>
        <h2 className="group-title">Practise this</h2>
        <div className="rows">
          {practice(slug).map((p) => (
            <Link key={p.id} href={`/problems/${p.id}`} className="row">
              <span className="row-meta"><Difficulty level={p.difficulty} /><small>{number(p.id)}</small></span>
              <span className="row-text"><h3>{p.title}</h3><p>{p.summary}</p></span>
              <span className="row-tags"><Tags tags={p.tags.slice(0, 1)} /><ArrowRight size={16} /></span>
            </Link>
          ))}
        </div>
        {next && <Link href={`/learn/${next.slug}`} className="text-link next">Next: {next.title} <ArrowRight size={14} /></Link>}
      </main>
    </>
  );
}
