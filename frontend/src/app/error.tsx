"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="card p-6 max-w-lg mx-auto mt-10 space-y-3 text-center">
      <h2 className="text-lg font-semibold text-[#191919]">Something went wrong</h2>
      <p className="text-xs text-[#5f6368]">{error.message || "Unexpected rendering error."}</p>
      <button onClick={reset} className="btn-primary px-4 py-1.5 text-xs">
        Try again
      </button>
    </div>
  );
}
