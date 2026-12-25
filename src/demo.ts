import { findProblem, parseSolution } from "./shared/library.ts";
import { scoreDesign, startingGraph, type Graph } from "./shared/score.ts";

type Design = { id: number; problemId: number; graph: Graph; score: number | null; updated: number; sample: number };
export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIX = "blueprint-arena:design:";

/** Answers the same requests as the server, keeping designs in the visitor's browser. */
export function createDemo(store: Store) {
  function read(id: number): Design | undefined {
    try { return JSON.parse(store.getItem(PREFIX + id) ?? "null") ?? undefined; } catch { return undefined; }
  }
  function save(design: Design) {
    try { store.setItem(PREFIX + design.id, JSON.stringify(design)); } catch { throw new Error("Your browser couldn't save this design. Its storage may be full or turned off."); }
  }
  // Each design has its own entry, so two open tabs don't overwrite each other's work.
  const ids = () => Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k.startsWith(PREFIX)).map((k) => Number(k.slice(PREFIX.length)));
  const now = () => Math.floor(Date.now() / 1000);

  return (method: string, path: string, body: any): unknown => {
    const key = `${method} ${path}`;
    if (key === "GET /me") return { user: { id: 0, email: "Saved in this browser" } };
    if (key === "GET /designs") return ids().flatMap((id) => read(id) ?? []).sort((a, b) => b.updated - a.updated || b.id - a.id);
    if (key === "POST /designs") {
      const problem = findProblem(body.problemId);
      if (!problem) throw new Error("Problem not found.");
      const id = Math.max(0, ...ids()) + 1;
      save({ id, problemId: problem.id, graph: body.sample ? parseSolution(problem.solution) : startingGraph(), score: null, updated: now(), sample: Number(body.sample) });
      return { id };
    }
    const design = read(Number(/^\/designs\/(\d+)$/.exec(path)?.[1]));
    const problem = design && findProblem(design.problemId);
    if (!problem) throw new Error("This design isn't in this browser. Designs stay on the device where you drew them.");
    if (method === "GET") return design;
    if (method === "PUT") {
      const result = body.check ? scoreDesign(problem, body.graph) : null;
      save({ ...design, graph: body.graph, score: result?.score ?? design.score, updated: now() });
      return { result };
    }
    if (method === "DELETE") { store.removeItem(PREFIX + design.id); return {}; }
    throw new Error("Not supported.");
  };
}
