export default function VolunteersLoading() {
  return (
    <div className="space-y-5" aria-label="Loading volunteer applications">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-primary/10" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded bg-primary/5" />
        </div>
        <div className="h-10 w-36 animate-pulse rounded-lg bg-primary/5" />
      </div>
      <div className="h-16 animate-pulse rounded-xl bg-primary/5" />
      {[0, 1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-xl bg-primary/5" />)}
    </div>
  );
}
