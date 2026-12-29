import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const db = new PGlite();
const a = randomUUID(),
  b = randomUUID(),
  id = randomUUID(),
  path = a + "/" + id + "/a.png";
await db.exec(`create role anon; create role authenticated;create role service_role bypassrls;
create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
create schema storage;create table storage.objects(name text,bucket_id text,metadata jsonb);
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
alter table storage.objects enable row level security;
grant usage on schema storage,auth to authenticated;
grant select,insert on storage.objects to authenticated;`);
for (const f of ["base", "hardening", "trigger-fresh-only", "save"])
  await db.exec(readFileSync("backend/" + f + ".sql", "utf8"));
await db.exec(
  `set role authenticated;set app.uid='${a}';insert into storage.objects values ('${path}','warranted-private','{"size":1234,"mimetype":"image/png"}')`,
);
const p = {
  mode: "add",
  id,
  name: "Test",
  bill_number: "X123",
  purchase_date: "2026-02-01",
  reviewed: true,
  brand: "",
  serial_number: "",
  seller: "",
  customer_name: "",
  notes: "",
};
const d = {
  id: randomUUID(),
  product_id: id,
  kind: "bill",
  storage_path: path,
  description: "",
  pages: 1,
  filename: "a.png",
  bytes: 1234,
  mime_type: "image/png",
  ocr_text: "",
};
const save = (card = null, doc = null, old = null) =>
  db.query("select public.warranted_save($1,$2,$3)", [card, doc, old]);
const count = async (t) =>
  (await db.query("select count(*)::int n from " + t)).rows[0].n;
await assert.rejects(save({ ...p, reviewed: false }), /Review required/);
await assert.rejects(save(p, { ...d, bytes: 2 }), /File missing/);
assert.equal(await count("products"), 0);
await save(p, d);
await save(null, { ...d, description: "Changed" }, path);
await assert.rejects(save(null, { ...d, pages: 4 }, path), /check constraint/);
const ts = (await db.query("select updated_at::text ts from products")).rows[0]
  .ts;
await save({ ...p, mode: "edit", updated_at: ts, name: "Updated" });
await assert.rejects(save({ ...p, mode: "edit", updated_at: ts }), /Stale/);
for (let i = 1; i < 5; i++) await save({ ...p, id: randomUUID() });
await assert.rejects(save({ ...p, id: randomUUID() }), /Five products/);
await db.exec(`set app.uid='${b}'`);
for (const t of ["products", "documents", "storage.objects"])
  assert.equal(await count(t), 0);
await assert.rejects(save(null, d), /File missing/);
await assert.rejects(
  db.exec(`insert into warranted_admins values ('${b}')`),
  /permission denied/,
);
await assert.rejects(db.exec("select warranted_totals()"), /permission denied/);
await db.exec("delete from products");
await db.exec(`set app.uid='${a}'`);
assert.equal(await count("products"), 5);
await db.exec("delete from products");
assert.equal(await count("documents"), 0);
await db.close();
console.log("Database checks passed");
