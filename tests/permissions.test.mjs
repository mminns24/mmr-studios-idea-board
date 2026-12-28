import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const db=new PGlite();
const member="11111111-1111-4111-8111-111111111111";
const stranger="22222222-2222-4222-8222-222222222222";
const admin="33333333-3333-4333-8333-333333333333";
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  insert into auth.users values ('${member}'), ('${stranger}'), ('${admin}');
  create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
  grant usage on schema auth to anon,authenticated;
`);
await db.exec(await fs.readFile(new URL("../supabase/migrations/20261228182644_mmr_idea_board.sql",import.meta.url),"utf8"));
await db.exec(await fs.readFile(new URL("../supabase/migrations/20261228182725_mmr_deny_direct_table_access.sql",import.meta.url),"utf8"));
await db.exec(`insert into mmr_internal.mmr_studio_admins(user_id) values ('${admin}')`);
async function as(role,uid="",isAnonymous=false){
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claims',$2,false)",[uid,JSON.stringify({is_anonymous:isAnonymous})]);
  await db.exec("set role "+role);
}
const board=async()=> (await db.query("select public.mmr_get_board() as data")).rows[0].data;
const save=async(id=null,title="Sample production")=>(await db.query("select public.mmr_save_idea($1,$2,$3,$4,$5,$6,$7) as data",[id,title,"Testing role-based access","video","working","2027-01-10","Studio member"])).rows[0].data;
await as("anon");
assert.deepEqual(await board(),[]);
await assert.rejects(()=>save(),/permission denied/i);
await assert.rejects(()=>db.query("select * from mmr_internal.mmr_ideas"),/permission denied/i);
await as("authenticated",member);
const row=await save();
assert.equal(row.canEdit,true);
assert.equal(row.dueDate,"2027-01-10");
assert.equal(row.status,"working");
assert.equal("owner_id" in row,false);
assert.equal((await board())[0].canEdit,true);
await assert.rejects(()=>save(null,""),/title/i);
await as("anon");
assert.equal((await board())[0].canEdit,false);
assert.equal((await board())[0].title,"Sample production");
await as("authenticated",stranger);
assert.equal((await board())[0].canEdit,false);
await assert.rejects(()=>save(row.id,"Unauthorized edit"),/permission/i);
await assert.rejects(()=>db.query("select public.mmr_delete_idea($1)",[row.id]),/permission/i);
await as("authenticated",member,true);
await assert.rejects(()=>save(),/Sign in/i);
await as("authenticated",member);
assert.equal((await save(row.id,"Edited production")).title,"Edited production");
await as("authenticated",admin);
assert.equal((await board())[0].canEdit,true);
assert.equal((await save(row.id,"Owner moderation")).title,"Owner moderation");
await db.query("select public.mmr_delete_idea($1)",[row.id]);
assert.deepEqual(await board(),[]);
await db.close();
console.log("Passed: public read, private ownership data, authenticated create, owner editing, unauthorized edit/delete rejection, anonymous rejection, validation, due date, and admin moderation.");
