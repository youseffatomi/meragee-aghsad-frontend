const ROWS = [0, 1, 2, 3, 4, 5] as const;

export default function SmsLogsLoading() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-5 w-32 rounded-full bg-surface-muted" />
        <div className="h-3 w-72 rounded-full bg-surface-muted" />
      </div>

      <div className="flex gap-2 rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="h-9 w-20 rounded-full bg-surface-muted" />
        <div className="h-9 w-20 rounded-full bg-surface-sunken" />
      </div>

      <div className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="mb-4 h-3 w-48 rounded-full bg-surface-muted" />
        <div className="flex flex-col gap-3">
          {ROWS.map((row) => (
            <div key={row} className="h-10 rounded-field bg-surface-sunken" />
          ))}
        </div>
      </div>
    </div>
  );
}
