// Jira Cloud REST API v3, used only to create tickets from watch drafts after the PM confirms.
// Auth: Basic with "email:api_token", base64-encoded
// (https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/).
// Description uses Atlassian Document Format (https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/).
import { requireEnv } from "@/lib/env";

export function jiraConfigured(): boolean {
  return Boolean(process.env.JIRA_BASE_URL && process.env.JIRA_EMAIL && process.env.JIRA_API_TOKEN);
}

export const jiraProject = () => process.env.JIRA_DEFAULT_PROJECT || "IS";

async function jira<T>(path: string, init?: RequestInit): Promise<T> {
  const base = requireEnv("JIRA_BASE_URL").replace(/\/+$/, "");
  const auth = Buffer.from(`${requireEnv("JIRA_EMAIL")}:${requireEnv("JIRA_API_TOKEN")}`).toString("base64");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { Authorization: `Basic ${auth}`, Accept: "application/json", "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 400);
    try {
      const j = JSON.parse(text) as { errorMessages?: string[]; errors?: Record<string, string> };
      detail = [...(j.errorMessages ?? []), ...Object.entries(j.errors ?? {}).map(([k, v]) => `${k}: ${v}`)].join("; ") || detail;
    } catch {}
    throw new Error(`Jira ${res.status}: ${detail}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

export type JiraOption = { id: string; name: string };
export type JiraOptions = { workTypes: JiraOption[]; priorities: JiraOption[]; components: JiraOption[]; assignees: JiraOption[] };

/** Choices for the draft form: work (issue) types, priorities, components and assignable people in the project. */
export async function jiraOptions(project = jiraProject()): Promise<JiraOptions> {
  const p = encodeURIComponent(project);
  const [types, priorities, components, users] = await Promise.all([
    jira<{ issueTypes?: { id: string; name: string; subtask?: boolean }[]; values?: { id: string; name: string; subtask?: boolean }[] }>(
      `/rest/api/3/issue/createmeta/${p}/issuetypes`,
    ),
    jira<{ id: string; name: string }[]>(`/rest/api/3/priority`).catch(() => []),
    jira<{ id: string; name: string }[]>(`/rest/api/3/project/${p}/components`).catch(() => []),
    jira<{ accountId: string; displayName: string; active?: boolean }[]>(`/rest/api/3/user/assignable/search?project=${p}&maxResults=100`).catch(() => []),
  ]);
  const typeList = types.issueTypes ?? types.values ?? [];
  return {
    workTypes: typeList.filter((t) => !t.subtask).map((t) => ({ id: t.id, name: t.name })),
    priorities: priorities.map((x) => ({ id: x.id, name: x.name })),
    components: components.map((x) => ({ id: x.id, name: x.name })),
    assignees: users.filter((u) => u.active !== false).map((u) => ({ id: u.accountId, name: u.displayName })),
  };
}

export type JiraDraft = {
  summary: string;
  description: string;
  link: string;
  workTypeId: string;
  priorityId?: string;
  componentId?: string;
  assigneeId?: string;
};

/** Plain text paragraphs plus a "Source" link, as Atlassian Document Format. */
export function toAdf(description: string, link: string) {
  const paragraphs = description
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] }));
  return {
    version: 1,
    type: "doc",
    content: [
      ...paragraphs,
      { type: "paragraph", content: [{ type: "text", text: "Source: " }, { type: "text", text: link, marks: [{ type: "link", attrs: { href: link } }] }] },
    ],
  };
}

export async function createJiraIssue(draft: JiraDraft, project = jiraProject()): Promise<{ key: string; url: string }> {
  const fields: Record<string, unknown> = {
    project: { key: project },
    issuetype: { id: draft.workTypeId },
    summary: draft.summary.slice(0, 250),
    description: toAdf(draft.description, draft.link),
  };
  if (draft.priorityId) fields.priority = { id: draft.priorityId };
  if (draft.componentId) fields.components = [{ id: draft.componentId }];
  if (draft.assigneeId) fields.assignee = { accountId: draft.assigneeId };
  const created = await jira<{ id: string; key: string }>(`/rest/api/3/issue`, { method: "POST", body: JSON.stringify({ fields }) });
  return { key: created.key, url: `${requireEnv("JIRA_BASE_URL").replace(/\/+$/, "")}/browse/${created.key}` };
}
