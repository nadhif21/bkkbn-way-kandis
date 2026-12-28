"use client";

import { useEffect, useRef, useState } from "react";
import type { FieldOption } from "@/lib/modules/types";

export function AreaSelect({
  id,
  name,
  defaultValue,
  options,
  className,
  invalid,
  describedBy,
}: {
  id: string;
  name: string;
  defaultValue: string;
  options: FieldOption[];
  className: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const ref = useRef<HTMLSelectElement>(null);
  const [value, setValue] = useState(defaultValue);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(() => setValue(ref.current?.value ?? ""), 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  return (
    <>
      <select
        ref={ref}
        id={id}
        name={name}
        defaultValue={defaultValue}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={className}
      >
        <option value="">— Belum ditentukan —</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label} · {option.cadre || "Belum ada kader"}
          </option>
        ))}
      </select>
      <p className="mt-2 rounded-lg bg-[#eff5ef] px-3 py-2 text-sm text-[#161d19]" aria-live="polite">
        Kader pendamping:{" "}
        <strong className={selected && !selected.cadre ? "text-[#97472e]" : "text-[#134235]"}>
          {selected ? selected.cadre || "Belum ada kader pada RT/LK ini" : "Pilih RT/LK terlebih dahulu"}
        </strong>
      </p>
    </>
  );
}
