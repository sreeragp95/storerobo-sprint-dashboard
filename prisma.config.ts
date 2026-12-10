import "dotenv/config";
import { defineConfig } from "prisma/config";

// The CLI (migrations, seed) uses Neon's direct connection.
// The app itself uses the pooled DATABASE_URL through the Neon adapter (src/lib/db.ts).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL_UNPOOLED"],
  },
});
