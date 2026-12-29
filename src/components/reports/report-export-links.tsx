export function ReportExportLinks({
  base,
  excelClassName,
  pdfClassName,
}: {
  base: string;
  excelClassName: string;
  pdfClassName: string;
}) {
  return (
    <>
      <a href={`${base}&format=xlsx`} className={excelClassName}>
        Ekspor Excel
      </a>
      <a href={`${base}&format=pdf`} className={pdfClassName}>
        Ekspor PDF
      </a>
    </>
  );
}
