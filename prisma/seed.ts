// Seeds internal store rules and sprints. Safe to run again: existing rows are left alone,
// so sprints edited in the app keep their edits. Run with `npm run db:seed`.
import "dotenv/config";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";
import { SEED_FROM, generateSprints, todayIST } from "../src/lib/sprints";
import { DEFAULT_SOURCES } from "../src/lib/watch/sources";

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be set");
const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });

const RULES = [
  { ruleType: "owner_email_contains", value: "mozilor", note: "Test store owner email" },
  { ruleType: "owner_email_contains", value: "webtoffee", note: "Test store owner email" },
  { ruleType: "domain_contains", value: "mozilor", note: "Team store domain" },
  { ruleType: "domain_contains", value: "webtoffee", note: "Team store domain" },
] as const;

async function main() {
  const rules = await db.excludedStore.createMany({ data: [...RULES], skipDuplicates: true });
  const watch = await db.watchSource.createMany({ data: DEFAULT_SOURCES.map((s) => ({ ...s })), skipDuplicates: true });
  console.log(`Watch sources added: ${watch.count}`);

  const sprints = generateSprints(SEED_FROM, todayIST());
  const added = await db.sprint.createMany({
    data: sprints.map((s) => ({
      name: s.name,
      startDate: new Date(`${s.startDate}T00:00:00Z`),
      endDate: new Date(`${s.endDate}T00:00:00Z`),
    })),
    skipDuplicates: true,
  });

  console.log(`Internal store rules added: ${rules.count} of ${RULES.length}`);
  console.log(
    `Sprints added: ${added.count} of ${sprints.length} (${sprints[0].name} to ${sprints.at(-1)!.name})`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
