function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function HighlightText({ text, query }: { text: string; query?: string | null }) {
  const needle = query?.trim() ?? "";
  if (!needle || !text) return text;

  const parts = text.split(new RegExp(`(${escapeRegExp(needle)})`, "gi"));
  if (parts.length === 1) return text;

  const lowered = needle.toLocaleLowerCase("id-ID");
  return parts.map((part, index) =>
    part.toLocaleLowerCase("id-ID") === lowered ? (
      <mark key={`${part}-${index}`} className="rounded-[2px] bg-[#ffe08a] px-0.5 font-semibold text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
