import { defineConfig } from "prisma/config";
import { resolveMigrationUrl } from "./src/lib/database-url";

// Prisma 7 has no `directUrl`: the single datasource URL below is used by the
// CLI (migrate, generate). The app connects separately through the pg driver
// adapter in src/lib/db.ts. Order: DIRECT_URL, DATABASE_URL, NETLIFY_DB_URL
// (injected by Netlify Database), then the local Docker database.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: resolveMigrationUrl(process.env) },
});
