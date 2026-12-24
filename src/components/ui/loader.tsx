import { cn } from "@/lib/utils";

/** A small spinning ring in the brand colour. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent", className)}
    />
  );
}

/** Centred spinner with a label, shown while a page's data loads. */
export function PageLoader({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("flex items-center justify-center gap-3 py-6 text-sm font-medium text-muted-foreground", className)}>
      <Spinner className="size-5" />
      {label}
    </div>
  );
}
