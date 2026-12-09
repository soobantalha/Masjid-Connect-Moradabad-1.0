export default function Loading() {
  return (
    <div className="page-shell py-12" aria-busy="true" aria-label="Loading page">
      <div className="skeleton h-5 w-40" />
      <div className="skeleton mt-5 h-12 w-full max-w-2xl" />
      <div className="skeleton mt-4 h-5 w-full max-w-xl" />
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        <div className="skeleton h-64" />
        <div className="skeleton h-64" />
        <div className="skeleton h-64" />
      </div>
    </div>
  );
}
