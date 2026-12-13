export default function Loading() {
  return (
    <div className="page py-16" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="tape h-3 max-w-xs animate-pulse" aria-hidden="true" />
    </div>
  );
}
