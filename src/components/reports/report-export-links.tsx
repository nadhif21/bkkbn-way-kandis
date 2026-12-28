"use client";

export function ReportExportLinks({
  base,
  excelClassName,
  pdfClassName,
}: {
  base: string;
  excelClassName: string;
  pdfClassName: string;
}) {
  function href(format: "xlsx" | "pdf") {
    const url = new URL(`${base}&format=${format}`, window.location.origin);
    const title = document.getElementById("archive-title");
    if (title instanceof HTMLInputElement && title.value.trim()) {
      url.searchParams.set("nama", title.value.trim());
    }
    return `${url.pathname}${url.search}`;
  }

  return (
    <>
      <a
        href={`${base}&format=xlsx`}
        onClick={(event) => {
          event.currentTarget.href = href("xlsx");
        }}
        className={excelClassName}
      >
        Ekspor Excel
      </a>
      <a
        href={`${base}&format=pdf`}
        onClick={(event) => {
          event.currentTarget.href = href("pdf");
        }}
        className={pdfClassName}
      >
        Ekspor PDF
      </a>
    </>
  );
}
