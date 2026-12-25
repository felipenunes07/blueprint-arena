import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { api, messageOf } from "../api.ts";
import { Header } from "../ui.tsx";

const PROBLEM = 4; // The news feed: enough parts to be interesting, few enough to fit the screen.

/** Opens a finished drawing right away. Coming back reopens the same one. */
export function Try() {
  const [, go] = useLocation();
  const [error, setError] = useState("");
  useEffect(() => {
    let left = false;
    (async () => {
      const all = await api<{ id: number; problemId: number; sample: number }[]>("GET", "/designs");
      const { id } = all.find((d) => d.sample && d.problemId === PROBLEM) ?? (await api<{ id: number }>("POST", "/designs", { problemId: PROBLEM, sample: true }));
      if (!left) go(`/design/${id}`, { replace: true });
    })().catch((e) => setError(messageOf(e)));
    return () => { left = true; };
  }, []);
  return error ? <><Header width={860} /><main className="notice"><h1>Couldn't open the demo</h1><p>{error}</p><Link href="/problems" className="btn solid">See all problems</Link></main></> : null;
}
