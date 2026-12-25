// Prints the messages people sent, newest first: npm run feedback
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { findProblem } from "../src/shared/library.ts";

const file = join(process.env.DATA_DIR ?? join(import.meta.dirname, "..", "data"), "app.db");
type Row = { message: string; page: string; created: number; email: string; problemId: number | null };
let rows: Row[] = [];
if (existsSync(file)) {
  const db = new DatabaseSync(file, { readOnly: true });
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'feedback'").get())
    rows = db.prepare("SELECT f.message, f.page, f.created, u.email, d.problem_id AS problemId FROM feedback f JOIN users u ON u.id = f.user_id LEFT JOIN designs d ON d.user_id = f.user_id AND f.page = '/design/' || d.id ORDER BY f.id DESC").all() as Row[];
  db.close();
}
// Hidden control characters in a message could otherwise change what the terminal shows.
const safe = (text: string) => text.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === "\n" ? c : ""));
const title = (r: Row) => { const p = r.problemId && findProblem(r.problemId); return p ? ` (${p.title})` : ""; };
if (!rows.length) console.log("Nenhum recado ainda.");
else console.log(`${rows.length} ${rows.length === 1 ? "recado" : "recados"}\n`);
for (const r of rows) console.log(`${new Date(r.created * 1000).toLocaleString("pt-BR")}  ${safe(r.email)}  ${safe(r.page)}${title(r)}\n  ${safe(r.message).replaceAll("\n", "\n  ")}\n`);
