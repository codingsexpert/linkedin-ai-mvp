export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="card h-24 bg-[#eae8e3]" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card h-44 bg-[#eae8e3]" />
        <div className="card h-44 bg-[#eae8e3]" />
      </div>
    </div>
  );
}
