// Post a message with the metrics bot. Needs the chat:write scope and the bot in the channel.
// https://docs.slack.dev/reference/methods/chat.postMessage
import { requireEnv, sleep } from "@/lib/env";

export async function postSlackMessage(channel: string, text: string, attempt = 0): Promise<void> {
  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: { Authorization: `Bearer ${requireEnv("SLACK_BOT_TOKEN")}`, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ channel, text, unfurl_links: false, unfurl_media: false }),
  });
  if (res.status === 429 && attempt < 3) {
    await sleep(Number(res.headers.get("retry-after") ?? "5") * 1000);
    return postSlackMessage(channel, text, attempt + 1);
  }
  const body = (await res.json()) as { ok: boolean; error?: string };
  if (!body.ok) throw new Error(`Slack chat.postMessage failed: ${body.error ?? res.status}`);
}
