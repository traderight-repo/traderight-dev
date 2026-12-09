// Usage: npm run make-admin -- <email>   Promotes an existing account to admin.
import { neon } from "@neondatabase/serverless";

const email = process.argv[2]?.trim();
if (!email) {
  console.error("Usage: npm run make-admin -- <email>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (expected in .env.local).");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const rows = await sql`UPDATE "user" SET role = 'admin' WHERE lower(email) = lower(${email}) RETURNING email`;
if (!rows.length) {
  console.error(`No account has the email ${email}. They must register first.`);
  process.exit(1);
}
console.log(`${rows[0].email} is now an admin.`);
