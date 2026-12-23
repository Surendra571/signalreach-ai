interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
}

export function Avatar({ name, size = "md" }: AvatarProps) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");

  const sizeCls =
    size === "sm"
      ? "h-7 w-7 text-xs"
      : size === "lg"
      ? "h-10 w-10 text-sm"
      : "h-8 w-8 text-xs";

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#F0EEFF] font-semibold text-[#6554E8] ${sizeCls}`}
      aria-hidden="true"
    >
      {initials || "?"}
    </div>
  );
}
