"use client";

const PALETTE = [
  "bg-[#0a66c2] text-white",
  "bg-[#0f766e] text-white",
  "bg-[#374151] text-white",
  "bg-[#1d4ed8] text-white",
  "bg-[#047857] text-white",
  "bg-[#9a3412] text-white",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getTone(seed: string): string {
  let acc = 0;
  for (let i = 0; i < seed.length; i++) acc += seed.charCodeAt(i);
  return PALETTE[acc % PALETTE.length];
}

export function Avatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dims =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-16 w-16 text-lg"
        : "h-11 w-11 text-sm";
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${dims} rounded-full object-cover shrink-0 bg-[#f4f2ee]`}
      />
    );
  }
  return (
    <div
      className={`${dims} ${getTone(name)} rounded-full flex items-center justify-center font-semibold shrink-0 select-none`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
