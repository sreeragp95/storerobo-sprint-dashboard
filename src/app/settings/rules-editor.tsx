"use client";

import { useState, useTransition } from "react";
import { addRule, deleteRule, previewRule, type RulePreview } from "./actions";

type Rule = { id: number; ruleType: string; value: string; note: string | null };

const TYPE_LABELS: Record<string, string> = {
  owner_email_contains: "Owner email contains",
  domain_contains: "Domain contains",
  domain_exact: "Exact domain",
};

export function RulesEditor({ rules, ownerEmailCount, testStores }: { rules: Rule[]; ownerEmailCount: number; testStores: string[] }) {
  const [ruleType, setRuleType] = useState("domain_exact");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<RulePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setPreview(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {ownerEmailCount === 0 && (
        <p className="rounded-lg border border-[#f5d37a] bg-[#fffaeb] px-3 py-2 text-xs text-[#93370d]">
          The Partner API doesn&apos;t provide shop owner emails, and none have been imported yet, so &ldquo;Owner email
          contains&rdquo; rules can&apos;t match anything. Until owner emails are imported, only the domain rules apply.
        </p>
      )}

      <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">Excluded automatically: {testStores.length} stores that made a test charge.</span> Only
          development stores can make test charges. For dev stores that never did, add an &ldquo;Exact domain&rdquo; rule below.
        </p>
        {testStores.length > 0 && (
          <details className="mt-1">
            <summary className="cursor-pointer select-none">Show stores</summary>
            <p className="mt-1 break-words">{testStores.join(", ")}</p>
          </details>
        )}
      </div>

      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border">
            <th className="py-2 font-medium">Rule</th>
            <th className="py-2 font-medium">Value</th>
            <th className="py-2 font-medium">Note</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rules.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className="py-2 text-muted-foreground">{TYPE_LABELS[r.ruleType] ?? r.ruleType}</td>
              <td className="py-2 font-medium">{r.value}</td>
              <td className="py-2 text-xs text-muted-foreground">{r.note}</td>
              <td className="py-2 text-right">
                <button
                  type="button"
                  disabled={pending}
                  className="text-xs text-muted-foreground hover:text-bad"
                  onClick={() => {
                    if (confirm(`Delete rule "${TYPE_LABELS[r.ruleType]}: ${r.value}"?`))
                      start(async () => {
                        const res = await deleteRule(r.id);
                        setMessage(res.ok ? (res.message ?? null) : res.error);
                      });
                  }}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <form
        className="flex flex-col gap-3 rounded-lg border border-border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          reset();
          start(async () => {
            const res = await previewRule(ruleType, value);
            if ("error" in res) setError(res.error);
            else setPreview(res);
          });
        }}
      >
        <h3 className="font-sans text-sm font-semibold">Add a rule</h3>
        <div className="flex flex-wrap gap-2">
          <select
            value={ruleType}
            onChange={(e) => {
              setRuleType(e.target.value);
              reset();
            }}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
            aria-label="Rule type"
          >
            <option value="domain_exact">Exact domain</option>
            <option value="domain_contains">Domain contains</option>
            <option value="owner_email_contains">Owner email contains</option>
          </select>
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              reset();
            }}
            placeholder={ruleType === "domain_exact" ? "qa-store.myshopify.com" : "mozilor"}
            className="h-9 min-w-56 flex-1 rounded-md border border-input px-2 text-sm"
            aria-label="Value"
            required
          />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="h-9 min-w-40 flex-1 rounded-md border border-input px-2 text-sm" aria-label="Note" />
          <button type="submit" disabled={pending} className="h-9 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted">
            Preview matches
          </button>
        </div>
        {error && <p className="text-xs text-bad">{error}</p>}
        {preview && (
          <div className="rounded-md bg-muted p-3 text-sm">
            {preview.warning && <p className="mb-2 text-xs text-[#93370d]">{preview.warning}</p>}
            <p className="font-medium">
              Matches {preview.matches.length} of {preview.totalShops} known stores
            </p>
            {preview.matches.length > 0 && (
              <ul className="mt-2 max-h-48 overflow-y-auto text-xs text-muted-foreground">
                {preview.matches.map((m, i) => (
                  <li key={i}>{m.domains.join(", ") || m.label}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await addRule(ruleType, value, note);
                  if (res.ok) {
                    setMessage(res.message ?? null);
                    setValue("");
                    setNote("");
                    reset();
                  } else setError(res.error);
                })
              }
              className="mt-3 h-8 rounded-md bg-brand px-3 text-xs font-medium text-white"
            >
              Save rule
            </button>
          </div>
        )}
        {message && <p className="text-xs text-good">{message}</p>}
      </form>
    </div>
  );
}
