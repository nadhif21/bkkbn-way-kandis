import Image from "next/image";
import {
  KB_COLUMN_EDGES,
  KB_MONTH_LABELS,
  KB_REGION_LABELS,
  kbRowCells,
  kbSignatureLabel,
  kbSignatureName,
} from "@/lib/reports/kb-format";
import type { ReportDocument } from "@/lib/reports/types";

const tableWidth = KB_COLUMN_EDGES[KB_COLUMN_EDGES.length - 1] - KB_COLUMN_EDGES[0];
const widths = KB_COLUMN_EDGES.slice(1).map(
  (edge, index) => `${(((edge - KB_COLUMN_EDGES[index]) / tableWidth) * 100).toFixed(3)}%`,
);

const cell = "border border-black px-0.5 py-0 align-middle leading-[1.25]";
const headerCell = `${cell} whitespace-nowrap text-center text-[6px] font-bold`;

export function KbReport({ report }: { report: ReportDocument }) {
  const format = report.kbFormat;
  if (!format) return null;

  return (
    <section className="kb-report mx-auto w-full max-w-[792px] overflow-x-auto bg-white p-3 text-[7px] text-black print:max-w-none print:overflow-visible print:p-0">
      <div className="min-w-[700px]">
        <div className="relative mb-1 min-h-[62px]">
          <Image
            src="/logo-bandar-lampung.png"
            alt="Logo Kota Bandar Lampung"
            width={50}
            height={57}
            className="absolute left-4 top-0 h-[57px] w-auto"
            unoptimized
          />
          <h2 className="pt-3 text-center text-[20px] font-bold leading-none">{report.title}</h2>
        </div>

        <div className="mb-2 grid grid-cols-[58px_1fr] gap-y-0 pl-0.5">
          {KB_REGION_LABELS.map(([label, key]) => {
            const value = report.region[key];
            return (
              <div key={key} className="contents">
                <span>{label}</span>
                <span>{value ? `: ${value}` : key === "environment" ? "" : ":"}</span>
              </div>
            );
          })}
        </div>

        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead className="print:table-row-group">
            <tr>
              <th rowSpan={2} className={headerCell}>NO</th>
              <th colSpan={2} className={headerCell}>NAMA</th>
              <th rowSpan={2} className={headerCell}>PUS</th>
              <th colSpan={3} className={headerCell}>KELOMPOK UMUR PUS</th>
              <th colSpan={12} className={headerCell}>KESERTAAN KB/BULAN</th>
              <th rowSpan={2} className={headerCell}>ALASAN TIDAK KB</th>
              <th rowSpan={2} className={headerCell}>PENYULUHAN</th>
              <th rowSpan={2} className={headerCell}>KETERANGAN</th>
            </tr>
            <tr>
              <th className={headerCell}>SUAMI</th>
              <th className={headerCell}>ISTRI</th>
              <th className={headerCell}>&lt;20 TH</th>
              <th className={headerCell}>20-30 TH</th>
              <th className={headerCell}>&gt; 30 TH</th>
              {KB_MONTH_LABELS.map((label) => (
                <th key={label} className={headerCell}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {format.rows.length === 0 ? (
              <tr>
                <td className={cell} />
                <td colSpan={21} className={`${cell} text-center`}>Tidak ada data</td>
              </tr>
            ) : (
              format.rows.map((row) => (
                <tr key={row.number} className="break-inside-avoid">
                  {kbRowCells(row).map((value, index) => (
                    <td
                      key={index}
                      className={`${cell} ${index === 1 || index === 2 ? "text-left" : "text-center"} whitespace-nowrap overflow-hidden`}
                    >
                      {value}
                    </td>
                  ))}
                </tr>
              ))
            )}
            {format.summary.map((item, index) => (
              <tr key={item.label} className="break-inside-avoid">
                {index === 0 ? (
                  <td rowSpan={format.summary.length} colSpan={4} className={`${cell} text-center`}>
                    Jumlah
                  </td>
                ) : null}
                <td colSpan={3} className={`${cell} text-left`}>{item.label}</td>
                {item.counts.map((count, monthIndex) => (
                  <td key={monthIndex} className={`${cell} text-center`}>{count}</td>
                ))}
                <td colSpan={3} className={`${cell} text-left`}>{item.legend}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 grid grid-cols-2 break-inside-avoid">
          {(["kader_sub_ppkbd", "plkb"] as const).map((type) => {
            const signature = report.signatures.find((item) => item.signerType === type);
            const image = signature?.image;
            const source = image
              ? `data:image/${image.format === "png" ? "png" : "jpeg"};base64,${Buffer.from(image.bytes).toString("base64")}`
              : null;
            return (
              <div key={type} className="text-center">
                <p>{kbSignatureLabel(type, signature?.position ?? "")}</p>
                <div className="relative h-12">
                  {source ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={source}
                      alt={`Tanda tangan ${signature?.name ?? ""}`}
                      className={`absolute left-1/2 -translate-x-1/2 object-contain ${type === "plkb" ? "-top-2 h-[92px] w-[50px]" : "-top-5 h-[123px] w-[92px]"}`}
                    />
                  ) : null}
                </div>
                <p>{kbSignatureName(type, signature?.name ?? "")}</p>
                {signature?.nip ? <p>NIP. {signature.nip}</p> : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
