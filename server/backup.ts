// npm run backup [-- folder]    saves a copy of every account, design and message. Safe while the site is running.
// npm run restore -- file       puts a copy back. The site must be stopped.
import { chmodSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const root = join(import.meta.dirname, "..");
type Counts = { users: number; designs: number };

/** Throws unless the file is a complete database of this site. */
function inspect(file: string): Counts {
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    if ((db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check !== "ok") throw new Error("damaged");
    return db.prepare("SELECT (SELECT COUNT(*) FROM users) users, (SELECT COUNT(*) FROM designs) designs").get() as Counts;
  } catch { throw new Error(`Este arquivo não é uma cópia válida do site: ${file}`); } finally { db?.close(); }
}

export async function save(database: string, folder: string): Promise<{ file: string } & Counts> {
  if (!existsSync(database)) throw new Error(`Não achei o banco do site em ${database}`);
  mkdirSync(folder, { recursive: true });
  // Local time, sortable: 2026-12-24-234903123
  const now = new Date();
  const stamp = now.toLocaleString("sv-SE").replace(" ", "-").replaceAll(":", "") + String(now.getMilliseconds()).padStart(3, "0");
  const file = join(folder, `blueprint-arena-${stamp}.db`);
  const partial = `${file}.partial`;
  try {
    const source = new DatabaseSync(database, { readOnly: true });
    try { await backup(source, partial); } finally { source.close(); }
    const copy = new DatabaseSync(partial);
    // One plain file, without anyone's open session in it.
    try { copy.exec("PRAGMA journal_mode = DELETE; DELETE FROM logins; VACUUM;"); } finally { copy.close(); }
    chmodSync(partial, 0o600);
    const counts = inspect(partial);
    // Only a checked copy gets the final name.
    renameSync(partial, file);
    return { file, ...counts };
  } catch (e) { rmSync(partial, { force: true }); throw e; }
}

export async function restore(file: string, database: string, folder: string): Promise<{ previous: string | null } & Counts> {
  if (!existsSync(file)) throw new Error(`Não achei a cópia: ${file}`);
  if (resolve(file) === resolve(database)) throw new Error("Escolha uma cópia, não o banco que o site está usando.");
  const counts = inspect(file);
  let previous: string | null = null;
  if (existsSync(database)) {
    const db = new DatabaseSync(database);
    try {
      // Leaving WAL needs the database to itself, so this fails while the site is running.
      db.exec("PRAGMA busy_timeout = 500; PRAGMA journal_mode = DELETE;");
    } catch { throw new Error("O site está ligado. Pare o site e tente de novo."); } finally { db.close(); }
    previous = (await save(database, folder)).file;
  }
  const source = new DatabaseSync(file, { readOnly: true });
  try { await backup(source, database); } finally { source.close(); }
  return { previous, ...counts };
}

if (import.meta.main) {
  const [action, target] = process.argv.slice(2);
  const database = join(process.env.DATA_DIR ?? join(root, "data"), "app.db");
  const folder = resolve(process.env.BACKUP_DIR ?? join(root, "backups"));
  const amount = ({ users, designs }: Counts) => `${users} ${users === 1 ? "conta" : "contas"} e ${designs} ${designs === 1 ? "desenho" : "desenhos"}`;
  try {
    if (action === "restore") {
      if (!target) throw new Error("Diga qual cópia: npm run restore -- caminho-da-copia.db");
      const done = await restore(resolve(target), database, folder);
      if (done.previous) console.log(`O que estava no site foi guardado antes em:\n  ${done.previous}`);
      console.log(`Cópia restaurada: ${amount(done)}. Ligue o site; todos precisarão entrar de novo.`);
    } else {
      const done = await save(database, target ? resolve(target) : folder);
      console.log(`Cópia feita e conferida: ${amount(done)}.\n  ${done.file}\nEla contém os e-mails das pessoas. Guarde em lugar seguro e fora deste computador.`);
    }
  } catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }
}
