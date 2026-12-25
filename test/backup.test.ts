import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createApi } from "../server/api.ts";
import { restore, save } from "../server/backup.ts";

const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), "arena-backup-"));
  const database = join(dir, "app.db");
  const api = createApi(database);
  return { dir, database, api, folder: join(dir, "copies") };
};
const run = (file: string, sql: string) => { const db = new DatabaseSync(file); try { db.exec("PRAGMA busy_timeout = 2000"); db.exec(sql); } finally { db.close(); } };
const emails = (file: string) => { const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare("SELECT email FROM users ORDER BY id").all().map((r) => r.email); } finally { db.close(); } };
const add = (id: number, email: string) => `INSERT INTO users VALUES (${id}, '${email}', x'00', x'00');`;

test("a copy made while the site runs has the newest data and no open sessions", async () => {
  const { database, api, folder } = setup();
  run(database, `${add(1, "ana@example.test")} INSERT INTO logins VALUES ('token', 1, 9999999999); INSERT INTO designs VALUES (1, 1, 1, '{}', 100, 0, 0); INSERT INTO feedback VALUES (1, 1, 'hi', '/', 0);`);
  const done = await save(database, folder);
  assert.deepEqual([done.users, done.designs], [1, 1]);
  assert.deepEqual(readdirSync(folder).length, 1, "one file and nothing left over");
  const copy = new DatabaseSync(done.file, { readOnly: true });
  assert.deepEqual({ ...copy.prepare("SELECT (SELECT COUNT(*) FROM logins) logins, (SELECT COUNT(*) FROM feedback) feedback").get() }, { logins: 0, feedback: 1 });
  copy.close();
  assert.equal((new DatabaseSync(database, { readOnly: true }).prepare("SELECT COUNT(*) n FROM logins").get() as { n: number }).n, 1, "people stay signed in");
  api.close();
});
test("restoring brings the copy back and keeps what was there", async () => {
  const { database, api, folder } = setup();
  run(database, add(1, "ana@example.test"));
  const copy = (await save(database, folder)).file;
  run(database, `DELETE FROM users; ${add(2, "bo@example.test")}`);

  await assert.rejects(restore(copy, database, folder), /ligado/);
  assert.deepEqual(emails(database), ["bo@example.test"], "nothing changes while the site is running");

  api.close();
  const done = await restore(copy, database, folder);
  assert.deepEqual(emails(database), ["ana@example.test"]);
  assert.deepEqual(emails(done.previous!), ["bo@example.test"]);
  createApi(database).close();
  assert.deepEqual(emails(database), ["ana@example.test"], "the site opens the restored database");
});
test("a lost database can be restored, and bad files are refused", async () => {
  const { dir, database, api, folder } = setup();
  run(database, `${add(1, "ana@example.test")} ${Array.from({ length: 300 }, (_, i) => `INSERT INTO designs VALUES (${i + 1}, 1, 1, '${"x".repeat(500)}', 0, 0, 0);`).join("")}`);
  const copy = (await save(database, folder)).file;
  api.close();
  const text = join(dir, "notes.txt");
  writeFileSync(text, "not a database");
  const broken = join(dir, "broken.db");
  copyFileSync(copy, broken);
  writeFileSync(broken, readFileSync(broken).fill(7, 8192, 60_000));
  const other = join(dir, "other.db");
  run(other, "CREATE TABLE things (id)");
  for (const bad of [text, broken, other]) await assert.rejects(restore(bad, database, folder), /não é uma cópia válida/, bad);
  await assert.rejects(restore(join(dir, "none.db"), database, folder), /Não achei/);
  await assert.rejects(restore(database, database, folder), /Escolha uma cópia/);
  await assert.rejects(save(join(dir, "none.db"), folder), /Não achei/);
  assert.deepEqual(emails(database), ["ana@example.test"]);

  const fresh = join(mkdtempSync(join(tmpdir(), "arena-backup-")), "app.db");
  assert.equal((await restore(copy, fresh, folder)).previous, null);
  assert.deepEqual(emails(fresh), ["ana@example.test"]);
  assert.ok(existsSync(copy));
});
