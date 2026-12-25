type Link = { source: string; target: string };

/** Positions for a drawing read left to right, one column per step away from the start. */
export function layout(ids: string[], edges: Link[]): Map<string, { x: number; y: number }> {
  const next = Map.groupBy(edges, (e) => e.source);
  // Depth-first order, leaving out arrows that lead back to where we came from, so loops end.
  const state = new Map<string, "open" | "done">();
  const forward = new Map<string, string[]>(ids.map((id) => [id, []]));
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, "open");
    for (const { target } of next.get(id) ?? []) {
      if (state.get(target) === "open") continue;
      forward.get(id)!.push(target);
      if (!state.has(target)) visit(target);
    }
    state.set(id, "done");
    order.unshift(id);
  };
  const targets = new Set(edges.map((e) => e.target));
  for (const id of [...ids.filter((id) => !targets.has(id)), ...ids]) if (!state.has(id)) visit(id);

  const column = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const id of order) for (const t of forward.get(id)!) column.set(t, Math.max(column.get(t)!, column.get(id)! + 1));
  const columns = Map.groupBy(ids, (id) => column.get(id)!);
  return new Map(ids.map((id) => {
    const depth = column.get(id)!;
    const peers = columns.get(depth)!;
    return [id, { x: depth * 230, y: Math.round((peers.indexOf(id) - (peers.length - 1) / 2) * 140) }];
  }));
}
