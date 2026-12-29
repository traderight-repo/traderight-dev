// Moves request photos and avatars from the public Blob store into the private one (backlog S2).
// Usage: node --env-file=.env.local scripts/privatise-photos.mjs [--test] [--apply]
//   default: dry run, prints counts.  --apply: copy each public blob to the private store, update the row, then
//   delete the public blob; every old→new URL is logged to privatise-photos-<time>.json first, for rollback.
//   --test: run against TEST_DATABASE_URL instead of DATABASE_URL.
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { del, put } from "@vercel/blob";

const apply = process.argv.includes("--apply");
const test = process.argv.includes("--test");
const dbUrl = test ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!dbUrl) throw new Error(`${test ? "TEST_DATABASE_URL" : "DATABASE_URL"} is not set.`);
if (test && dbUrl === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL equals DATABASE_URL; refusing.");
if (apply && (!process.env.BLOB_READ_WRITE_TOKEN || !process.env.PUBLIC_BLOB_READ_WRITE_TOKEN)) {
  throw new Error("BLOB_READ_WRITE_TOKEN and PUBLIC_BLOB_READ_WRITE_TOKEN must both be set.");
}

const sql = neon(dbUrl);
const PUBLIC = "%.public.blob.vercel-storage.com/%";
const requests = await sql`select id, photo_url as url from exchange_request where photo_url like ${PUBLIC}`;
const avatars = await sql`select id, image as url from "user" where image like ${PUBLIC}`;
console.log(`${test ? "TEST" : "PRODUCTION"} database: ${requests.length} public request photos, ${avatars.length} public avatars.`);
if (!apply) {
  console.log("Dry run; pass --apply to move them.");
  process.exit(0);
}

const logFile = `privatise-photos-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
const log = [];
let failed = 0;
for (const [table, rows] of [["exchange_request", requests], ["user", avatars]]) {
  for (const { id, url } of rows) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`fetch ${res.status}`);
      const { url: next } = await put(new URL(url).pathname.slice(1), Buffer.from(await res.arrayBuffer()), {
        access: "private", contentType: "image/jpeg", allowOverwrite: true,
      });
      // only if the row still points at the old URL (the member may have changed it meanwhile)
      const updated = table === "user"
        ? await sql`update "user" set image = ${next} where id = ${id} and image = ${url} returning id`
        : await sql`update exchange_request set photo_url = ${next} where id = ${id} and photo_url = ${url} returning id`;
      if (!updated.length) {
        await del(next);
        console.log(`skipped ${table} ${id}: changed meanwhile`);
        continue;
      }
      log.push({ table, id, old: url, new: next });
      writeFileSync(logFile, JSON.stringify(log, null, 2)); // before the delete, so a crash still leaves the record
      await del(url, { token: process.env.PUBLIC_BLOB_READ_WRITE_TOKEN });
      console.log(`${table} ${id}: ${url} -> ${next}`);
    } catch (e) {
      failed++;
      console.error(`failed ${table} ${id}:`, e.message);
    }
  }
}
console.log(`Moved ${log.length}, failed ${failed}. Log: ${log.length ? logFile : "(nothing moved)"}`);
process.exit(failed ? 1 : 0);
