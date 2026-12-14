// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";

it("isolates two workspaces and only deletes the caller after recent sign-in", async () => {
  const db = new PGlite();
  const a = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  const b = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
  const tables = ["career_profiles", "job_watchers", "discovered_jobs", "applications", "workspace_drafts"];
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create table auth.sessions(id uuid primary key, user_id uuid references auth.users on delete cascade, created_at timestamptz);
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id', current_setting('test.uid'))$$;
      grant usage on schema auth to authenticated;
    `);
    for (const migration of ["001_initial_schema", "002_workspace_drafts", "003_account_privacy"]) {
      await db.exec(readFileSync("supabase/migrations/" + migration + ".sql", "utf8")
        .replace('create extension if not exists "pgcrypto";', ""));
    }
    await db.exec("grant select,insert,update,delete on all tables in schema public to authenticated");
    for (const id of [a,b]) {
      await db.exec(`
        insert into auth.users values ('${id}');
        insert into auth.sessions values ('${id}','${id}',now() - interval '1 hour');
        set role authenticated;
        set test.uid = '${id}';
        insert into career_profiles(user_id) values ('${id}');
        insert into job_watchers(id,user_id,name,source) values ('${id}','${id}','Test','lever');
        insert into discovered_jobs(id,user_id,watcher_id,external_id,source,title,company,url)
          values ('${id}','${id}','${id}','1','lever','Role','Example','');
        insert into applications(user_id,company,role_title,job_id) values ('${id}','Example','Role','${id}');
        insert into workspace_drafts values ('${id}', 'cv-spruce-batch-workspace-v1', '{}', gen_random_uuid(), now());
        reset role;
      `);
    }
    await db.exec("set role authenticated");
    for (const table of tables) {
      expect((await db.query("select user_id from " + table)).rows).toEqual([{user_id:b}]);
      expect((await db.query("delete from " + table + " where user_id=$1 returning user_id",[a])).rows).toEqual([]);
    }
    await expect(db.query("update applications set job_id=$1", [a])).rejects.toThrow(/row-level security/);
    await expect(db.query("update discovered_jobs set watcher_id=$1", [a])).rejects.toThrow(/row-level security/);
    await expect(db.exec("select delete_my_cv_spruce_account()")).rejects.toThrow(/sign in again/);
    await db.exec("reset role; update auth.sessions set created_at=now(); set role authenticated; select delete_my_cv_spruce_account(); reset role;");
    for (const table of tables) expect((await db.query("select user_id from " + table)).rows).toEqual([{user_id:a}]);
    expect((await db.query("select id from auth.users")).rows).toEqual([{id:a}]);
  } finally { await db.close(); }
}, 30000);
