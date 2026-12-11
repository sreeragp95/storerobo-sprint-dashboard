/** True if the email's domain is in the comma-separated allowlist (case-insensitive, exact domain). */
export function emailAllowed(email: string | null | undefined, allowedDomains: string | undefined): boolean {
  if (!email) return false;
  const domains = (allowedDomains ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  const at = email.lastIndexOf("@");
  if (at === -1) return false;
  return domains.includes(email.slice(at + 1).trim().toLowerCase());
}
