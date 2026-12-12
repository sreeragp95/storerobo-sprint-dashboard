/**
 * True if the email is allowed by the comma-separated allowlist (case-insensitive).
 * An entry with "@" in the middle is one exact address (someone@example.com); any other entry is a domain
 * (example.com or @example.com), matched exactly, so subdomains and look-alikes don't pass.
 */
export function emailAllowed(email: string | null | undefined, allowList: string | undefined): boolean {
  if (!email) return false;
  const address = email.trim().toLowerCase();
  const at = address.lastIndexOf("@");
  if (at <= 0) return false;
  const domain = address.slice(at + 1);
  return (allowList ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .some((entry) => (entry.indexOf("@") > 0 ? entry === address : entry.replace(/^@/, "") === domain));
}
