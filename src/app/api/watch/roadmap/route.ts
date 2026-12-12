// Roadmap candidates as CSV, for the quarter planning sheet.
import { getUser } from "@/auth";
import { db } from "@/lib/db";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Quote every cell; a leading =, +, - or @ is prefixed so spreadsheets do not run it as a formula.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET() {
  if (!(await getUser())) return Response.json({ error: "Sign in required" }, { status: 401 });
  const items = await db.watchItem.findMany({
    where: { onRoadmapAt: { not: null } },
    include: { source: { select: { name: true, competitorName: true } } },
    orderBy: { onRoadmapAt: "asc" },
  });
  const header = ["Added", "Competitor or source", "Title", "Type", "Gap", "Impact", "Areas", "Why it matters", "Status", "Jira", "Link"];
  const rows = items.map((i) => [
    i.onRoadmapAt!.toISOString().slice(0, 10),
    i.source.competitorName ?? i.source.name,
    i.title ?? i.rawTitle,
    i.type,
    i.gap,
    i.impact,
    i.areas.join("; "),
    i.whyItMatters,
    i.status === "NotRelevant" ? "Not relevant" : i.status,
    i.jiraKey,
    i.link,
  ]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="roadmap-candidates-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
