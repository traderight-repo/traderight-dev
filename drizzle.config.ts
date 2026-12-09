import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./db/migrations",
  dialect: "postgresql",
  // unpooled: migrations need a direct connection
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED! },
});
