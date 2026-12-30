import { defineConfig } from "prisma/config";

// Prisma 7 has no `directUrl`: the single datasource URL below is used by the
// CLI (migrate, generate). The app connects separately through the pg driver
// adapter in src/lib/db.ts using DATABASE_URL.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      "postgresql://mfm:mfm@localhost:5432/mfm",
  },
});
