export default function Loading() {
  return (
    <main className="mx-auto max-w-7xl animate-pulse px-4 py-8">
      <div className="h-56 rounded-3xl bg-neutral-900" />
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div className="h-72 rounded-2xl bg-neutral-900" key={i} />
        ))}
      </div>
    </main>
  );
}
