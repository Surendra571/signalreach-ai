import { Search, ChevronLeft, ChevronRight } from "lucide-react";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="h-4 w-4 text-[#777B91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#E9EAF2] bg-white pl-9 pr-3 py-2 text-sm text-[#17172A] placeholder:text-[#777B91] focus:border-[#6554E8] focus:outline-none focus:ring-2 focus:ring-[#6554E8]/15"
      />
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-[#E9EAF2] px-4 py-3 text-xs text-[#777B91]">
      <span>
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E9EAF2] bg-white px-2.5 py-1.5 font-medium text-[#17172A] hover:bg-[#F7F8FC] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E9EAF2] bg-white px-2.5 py-1.5 font-medium text-[#17172A] hover:bg-[#F7F8FC] disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
