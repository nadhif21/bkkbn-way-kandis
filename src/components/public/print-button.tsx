"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-9 items-center rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 print:hidden"
    >
      Cetak
    </button>
  );
}
