import Image from "next/image";
import {
  PPKBD_COLUMN_EDGES,
  PPKBD_METHOD_LABELS,
  PPKBD_REASON_LABELS,
  ppkbdRowCells,
  ppkbdNameRow,
  ppkbdSignatureLabel,
  kbSignatureName,
} from "@/lib/reports/kb-format";
import type { ReportDocument } from "@/lib/reports/types";

const tableWidth = PPKBD_COLUMN_EDGES[PPKBD_COLUMN_EDGES.length - 1] - PPKBD_COLUMN_EDGES[0];
const widths = PPKBD_COLUMN_EDGES.slice(1).map(
  (edge, index) => `${(((edge - PPKBD_COLUMN_EDGES[index]) / tableWidth) * 100).toFixed(3)}%`,
);

const cell = "border border-black px-1 py-1 align-middle leading-[1.25]";
const headerCell = `${cell} text-center font-bold`;

export function PpkbdReport({ report }: { report: ReportDocument }) {
  const format = report.ppkbdFormat;
  if (!format) return null;

  const region = [
    ["Provinsi", report.region.province],
    ["Kab/Kota", report.region.city],
    ["Kecamatan", report.region.district],
    ["Kelurahan", report.region.village],
    ppkbdNameRow(report),
    ["Bulan", format.monthLabel],
  ];

  return (
    <section className="kb-report mx-auto w-full max-w-[792px] overflow-x-auto bg-white p-3 text-[9px] text-black print:max-w-none print:overflow-visible print:p-0">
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

        <div className={`mb-3 grid pl-0.5 ${format.leaderLabel ? "grid-cols-[84px_1fr]" : "grid-cols-[72px_1fr]"}`}>
          {region.map(([label, value]) => (
            <div key={label} className="contents">
              <span>{label}</span>
              <span>{value ? `: ${value}` : ":"}</span>
            </div>
          ))}
        </div>

        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead className="print:table-header-group">
            <tr>
              <th rowSpan={2} className={headerCell}>NO</th>
              <th rowSpan={2} className={headerCell}>Lingkungan (LK/RT)</th>
              <th rowSpan={2} className={headerCell}>JUMLAH PUS</th>
              <th colSpan={3} className={headerCell}>JUMLAH KELOMPOK UMUR PUS</th>
              <th colSpan={7} className={headerCell}>JUMLAH PENGGUNA KB</th>
              <th colSpan={4} className={headerCell}>ALASAN TIDAK BER-KB</th>
              <th rowSpan={2} className={headerCell}>KETERANGAN</th>
            </tr>
            <tr>
              <th className={headerCell}>&lt;20 TH</th>
              <th className={headerCell}>20-30 TH</th>
              <th className={headerCell}>&gt; 30 TH</th>
              {PPKBD_METHOD_LABELS.map((label) => (
                <th key={label} className={headerCell}>{label}</th>
              ))}
              {PPKBD_REASON_LABELS.map((label) => (
                <th key={label} className={headerCell}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {format.rows.length === 0 ? (
              <tr>
                <td className={cell} />
                <td colSpan={17} className={`${cell} text-center`}>Tidak ada data</td>
              </tr>
            ) : (
              format.rows.map((row) => (
                <tr key={row.number} className="break-inside-avoid">
                  {ppkbdRowCells(row).map((value, index) => (
                    <td key={index} className={`${cell} ${index === 1 ? "text-left" : "text-center"}`}>
                      {value}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="mt-4 grid grid-cols-2 break-inside-avoid">
          {(["kader_sub_ppkbd", "plkb"] as const).map((type) => {
            const signature = report.signatures.find((item) => item.signerType === type);
            const image = signature?.image;
            const source = image
              ? `data:image/${image.format === "png" ? "png" : "jpeg"};base64,${Buffer.from(image.bytes).toString("base64")}`
              : null;
            return (
              <div key={type} className="text-center">
                <p>{ppkbdSignatureLabel(type, format.leaderLabel)}</p>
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
