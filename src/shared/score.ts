import { kindOf, type Check, type ComponentType, type Problem } from "./problems.ts";

export const MAX_REPLICAS = 50;

export type Graph = {
  nodes: { id: string; type: ComponentType; x: number; y: number; replicas: number; note: string }[];
  edges: { source: string; target: string }[];
};
export const startingGraph = (): Graph => ({ nodes: [{ id: "n1", type: "client", x: 80, y: 160, replicas: 1, note: "" }], edges: [] });
export type Result = { score: number; checks: { label: string; hint: string; passed: boolean }[] };

export function connects(graph: Graph, check: Pick<Check, "from" | "to">): boolean {
  const typeOf = new Map(graph.nodes.map((n) => [n.id, kindOf(n.type)]));
  const queue = graph.nodes.filter((n) => check.from.includes(kindOf(n.type))).map((n) => n.id);
  const seen = new Set(queue);
  for (const id of queue) {
    for (const edge of graph.edges) {
      if (edge.source !== id) continue;
      const type = typeOf.get(edge.target);
      if (type && check.to.includes(type)) return true;
      if (type && !seen.has(edge.target)) {
        seen.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return false;
}

export function scoreDesign(problem: Problem, graph: Graph): Result {
  const checks = problem.checks.map((c) => ({ label: c.label, hint: c.hint, passed: connects(graph, c) }));
  return { score: Math.round((100 * checks.filter((c) => c.passed).length) / checks.length), checks };
}
