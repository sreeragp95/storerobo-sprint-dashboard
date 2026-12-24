"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/loader";

const START_EVENT = "app:navigation-start";
// Don't flash the badge for navigations that finish almost at once.
const SHOW_AFTER_MS = 150;
// Never leave the loader up if a navigation is abandoned.
const GIVE_UP_AFTER_MS = 30_000;

/** Call before router.push() so the loader shows for code-driven navigations too. */
export function startNavigationLoader() {
  window.dispatchEvent(new Event(START_EVENT));
}

function isInAppLinkClick(e: MouseEvent): boolean {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || !a.href || a.hasAttribute("download")) return false;
  if (a.target && a.target !== "_self") return false;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return false;
  // Route handlers (sign-in, downloads) are full page loads, not in-app navigations.
  if (url.pathname.startsWith("/api/")) return false;
  return url.pathname + url.search !== location.pathname + location.search;
}

/**
 * A thin progress bar at the top and a "Loading…" badge while the app moves to another page,
 * period, tab or filter. Without it the old page stays on screen with no sign that anything is happening.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = pathname + (search ? `?${search}` : "");
  // The page a navigation started from; once the URL differs, the new page has arrived.
  const [nav, setNav] = useState<{ from: string; id: number } | null>(null);
  const [shownId, setShownId] = useState<number | null>(null);

  useEffect(() => {
    const start = () => setNav({ from: location.pathname + location.search, id: Date.now() });
    const onClick = (e: MouseEvent) => {
      if (isInAppLinkClick(e)) start();
    };
    // Capture phase: runs before next/link handles the click.
    document.addEventListener("click", onClick, true);
    window.addEventListener(START_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(START_EVENT, start);
    };
  }, []);

  useEffect(() => {
    if (!nav) return;
    const show = setTimeout(() => setShownId(nav.id), SHOW_AFTER_MS);
    const giveUp = setTimeout(() => setNav(null), GIVE_UP_AFTER_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(giveUp);
    };
  }, [nav]);

  const visible = nav !== null && nav.from === current && shownId === nav.id;
  if (!visible) return null;
  return (
    <>
      <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-brand/15">
        <div className="h-full w-1/3 animate-[nav-progress_1.1s_ease-in-out_infinite] bg-brand" />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="fixed left-1/2 top-3 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium shadow-lg"
      >
        <Spinner />
        Loading…
      </div>
    </>
  );
}
