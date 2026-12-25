import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Link, Redirect, Route, Switch, useLocation } from "wouter";
import { api, AuthContext, DEMO, useAuth, type User } from "./api.ts";
import { AuthPage } from "./pages/Auth.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { Home } from "./pages/Home.tsx";
import { LearnArticle, LearnList } from "./pages/Learn.tsx";
import { ProblemDetail, ProblemList } from "./pages/Problems.tsx";
import { Try } from "./pages/Try.tsx";
import { Header } from "./ui.tsx";
import "./styles.css";

const Canvas = lazy(() => import("./pages/Canvas.tsx"));

function Private({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [path] = useLocation();
  return user ? children : <Redirect to={`/sign-in?next=${encodeURIComponent(path)}`} replace />;
}

function ScrollToTop() {
  const [path] = useLocation();
  // Braces matter: scrollTo returns a promise in recent browsers, which React would treat as a cleanup.
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return null;
}

function App() {
  const [user, setUser] = useState<User | null>();
  useEffect(() => {
    api<{ user: User | null }>("GET", "/me").then((r) => setUser(r.user), () => setUser(null));
  }, []);
  if (user === undefined) return null;
  return (
    <AuthContext value={{ user, setUser }}>
      <ScrollToTop />
      <Suspense fallback={<p className="notice">Loading canvas…</p>}>
        <Switch>
          <Route path="/"><Home /></Route>
          {DEMO && <Route path="/try"><Try /></Route>}
          {DEMO && <Route path={/^\/sign-(in|up)$/}><Redirect to="/dashboard" replace /></Route>}
          <Route path="/sign-in"><AuthPage key="in" mode="sign-in" /></Route>
          <Route path="/sign-up"><AuthPage key="up" mode="sign-up" /></Route>
          <Route path="/problems"><ProblemList /></Route>
          <Route path="/problems/:id">{(p) => <ProblemDetail id={Number(p.id)} />}</Route>
          <Route path="/learn"><LearnList /></Route>
          <Route path="/learn/:slug">{(p) => <LearnArticle slug={p.slug} />}</Route>
          <Route path="/dashboard"><Private><Dashboard /></Private></Route>
          <Route path="/design/:id">{(p) => <Private><Canvas key={p.id} id={Number(p.id)} /></Private>}</Route>
          <Route>
            <Header width={860} />
            <main className="notice"><h1>Page not found</h1><Link href="/" className="btn solid">Go home</Link></main>
          </Route>
        </Switch>
      </Suspense>
    </AuthContext>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
