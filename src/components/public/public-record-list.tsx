import Link from "next/link";
import { MONTHS, UUID_PATTERN } from "@/lib/modules/definitions";
import { relationLabel } from "@/lib/modules/references";
import type { FieldDefinition } from "@/lib/modules/types";
import { listPublicRecords, loadPublicReferences } from "@/lib/public/data";
import { publicFields, publicListPath, type PublicModule } from "@/lib/public/modules";
import { KbRowPopup } from "./kb-row-popup";
import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import { LoadingRegion } from "@/components/ui/loading-state";
import type { KbInputPerson } from "./kb-input-dialog";
import { monthLabel, periodModule } from "@/lib/periods/modules";
import { periodTerms } from "@/lib/periods/shared";
import { HighlightText } from "@/components/ui/highlight-text";

const PAGE_SIZE = 25;

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: unknown) {
  if (typeof value !== "string" || !value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

export function publicDisplayValue(record: Record<string, unknown>, field: FieldDefinition) {
  if (field.type === "reference") return relationLabel(record, field.name) || "—";
  const value = record[field.name];
  if (value === null || value === undefined || value === "") return "—";
  if (field.type === "boolean") return value ? "Ya" : "Tidak";
  if (field.type === "date") return formatDate(value);
  if (field.type === "month") return monthLabel(value);
  if (field.type === "select") return field.options?.find((option) => option.value === value)?.label ?? String(value);
  return String(value);
}

function oneRelation(value: unknown) {
  const item = Array.isArray(value) ? value[0] : value;
  return item && typeof item === "object" ? (item as Record<string, unknown>) : null;
}

function ageFromBirth(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value)) return "";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;
  const beforeBirthday = today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age >= 0 ? String(age) : "";
}

function kbPerson(row: Record<string, unknown>): KbInputPerson {
  const family = oneRelation(row.family);
  const cadre = oneRelation(family?.cadre);
  const birth = typeof family?.wife_birth_date === "string" ? family.wife_birth_date : "";
  return {
    id: String(row.id),
    cadre: String(cadre?.name ?? ""),
    husband: String(family?.husband_name ?? ""),
    wife: String(family?.wife_name ?? ""),
    birthDate: formatDate(birth),
    age: ageFromBirth(birth),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function buildQuery(path: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

const messages: Record<string, string> = {
  ditambahkan: "Data berhasil ditambahkan.",
  diubah: "Perubahan data berhasil disimpan.",
};

export async function PublicRecordList({
  publicModule,
  searchParams,
  fixedParent,
}: {
  publicModule: PublicModule;
  searchParams: SearchParams;
  fixedParent?: string;
}) {
  const definition = publicModule.definition;
  const listPath = fixedParent && publicModule.detail ? `${definitionPath(publicModule)}/${fixedParent}` : publicListPath(publicModule.key);
  const q = (first(searchParams.q) ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(first(searchParams.halaman) ?? "1", 10) || 1);
  const cadre = first(searchParams.kader) ?? "";
  const yearText = publicModule.key === "kb" ? (first(searchParams.tahun) ?? "").trim() : "";
  const year = /^\d{4}$/.test(yearText) ? Number(yearText) : null;
  const parentParam = definition.parentFilter ? first(searchParams[definition.parentFilter.param]) ?? "" : "";
  const parentId = fixedParent ?? (parentParam && UUID_PATTERN.test(parentParam) ? parentParam : null);

  const listModule = fixedParent && publicModule.detail ? publicModule.detail.history : publicModule.key;
  const [result, references] = await Promise.all([
    listPublicRecords(listModule, {
      search: q,
      cadreId: cadre || null,
      year,
      parentId,
      page,
      pageSize: PAGE_SIZE,
    }),
    loadPublicReferences(),
  ]);

  const periodYear = (result.ok ? result.periodYear : null) ?? references.periodYear ?? null;
  const baseShown = fixedParent && publicModule.detail
    ? (await import("@/lib/modules/definitions")).modules[publicModule.detail.history]
    : definition;
  const structure = result.ok ? result.structure : references.structure;
  const terms = periodTerms(structure);
  const shownDefinition = periodYear ? periodModule(baseShown, structure) : baseShown;
  const assistantFilter = terms.isNew && shownDefinition.key === "tpk";
  const filterOptions = assistantFilter ? references.options.tpk_teams : references.options.cadres;
  const columns = publicFields(shownDefinition, false).filter((field) => !(fixedParent && field.name === shownDefinition.parentFilter?.column));
  const monthColumns = new Set(MONTHS.map((month) => month.column));
  const supportsCadre = baseShown.fields.some((field) => field.name === "cadre_id" || field.name === "recorded_by") || shownDefinition.key === "kb";
  const shownYear = periodYear ? "" : yearText;

  const current: Record<string, string | undefined> = {
    q: q || undefined,
    kader: cadre || undefined,
    tahun: shownYear || undefined,
    ...(definition.parentFilter && parentId && !fixedParent ? { [definition.parentFilter.param]: parentId } : {}),
  };

  const total = result.ok ? result.total : 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const message = messages[first(searchParams.pesan) ?? ""];
  const from = (page - 1) * PAGE_SIZE;
  const editModule = listModule;
  const popupEnabled = listModule === "kb";
  const people = popupEnabled && result.ok ? result.rows.map(kbPerson) : [];

  const listContent = (
    <section>
      {message ? (
        <div role="status" className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
          {message}
        </div>
      ) : null}
      {!result.ok ? (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {result.message}
        </div>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-[#c0c8c3] bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <RealtimeFilterForm action={listPath} className="flex flex-wrap items-end gap-3" role="search">
          {definition.parentFilter && parentId && !fixedParent ? (
            <input type="hidden" name={definition.parentFilter.param} value={parentId} />
          ) : null}
          <div>
            <label htmlFor="public-search" className="mb-1 block text-xs font-medium text-slate-600">
              Pencarian
            </label>
            <input
              id="public-search"
              name="q"
              defaultValue={q}
              maxLength={80}
              placeholder="Cari nama, NIK, nomor HP, atau keterangan"
              className="h-10 w-full min-w-64 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          {supportsCadre ? (
            <div>
              <label htmlFor="public-cadre" className="mb-1 block text-xs font-medium text-slate-600">
                {assistantFilter ? "Nama Pendamping KRS" : terms.isNew ? "Nama Kader KB dan Dalduk" : "Nama Kader"}
              </label>
              <select id="public-cadre" name="kader" defaultValue={cadre} className="h-10 min-w-48 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="">{assistantFilter ? "Semua Pendamping" : "Semua Kader"}</option>
                {filterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {periodYear ? (
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-600">Periode</span>
              <p className="flex h-10 items-center rounded-lg bg-[#eff5ef] px-3 text-sm font-semibold text-[#134235]">{periodYear}</p>
            </div>
          ) : publicModule.key === "kb" && !fixedParent ? (
            <div>
              <label htmlFor="public-year" className="mb-1 block text-xs font-medium text-slate-600">
                Tahun
              </label>
              <input id="public-year" name="tahun" defaultValue={yearText} inputMode="numeric" pattern="\d{4}" placeholder="Semua" className="h-10 w-28 rounded-lg border border-slate-300 bg-white px-3 text-sm" />
            </div>
          ) : null}
          {q || cadre || shownYear ? (
            <Link href={listPath} className="inline-flex h-10 items-center px-2 text-sm text-slate-600 hover:text-slate-900">
              Reset
            </Link>
          ) : null}
        </RealtimeFilterForm>
        <p className="text-sm text-slate-600 lg:pb-2 lg:text-right">
          Menampilkan <span className="font-mono font-medium tabular-nums">{total.toLocaleString("id-ID")}</span> data{q ? ` untuk pencarian “${q}”` : ""}
          {popupEnabled ? <>. Klik nama atau baris orang untuk membuka formulir mendata.</> : null}
        </p>
      </div>

      <LoadingRegion>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="data-table w-full min-w-[720px] text-left text-sm">
          <thead className="bg-teal-50 text-xs uppercase tracking-wide text-teal-950">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">No</th>
              {columns.map((field) => (
                <th key={field.name} scope="col" className={`whitespace-nowrap px-3 py-2 font-medium ${monthColumns.has(field.name) ? "text-center" : ""}`}>
                  {monthColumns.has(field.name) ? MONTHS.find((month) => month.column === field.name)?.short : field.label}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 text-right font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!result.ok || result.rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-10 text-center text-slate-500">
                  {result.ok ? "Tidak ada data untuk ditampilkan." : "Data tidak dapat dimuat."}
                </td>
              </tr>
            ) : (
              result.rows.map((row, index) => {
                const id = String(row.id);
                return (
                  <tr key={id} data-kb-id={popupEnabled ? id : undefined} className={`align-top hover:bg-slate-50 ${popupEnabled ? "cursor-pointer hover:bg-sky-50" : ""}`}>
                    <td className="px-3 py-2 text-slate-500">{from + index + 1}</td>
                    {columns.map((field) => {
                      const text = publicDisplayValue(row, field);
                      return (
                      <td key={field.name} className={`px-3 py-2 ${monthColumns.has(field.name) ? "text-center font-mono" : ""} ${field.name === "nik" || field.type === "date" ? "font-mono text-[13px]" : ""} ${field.type === "textarea" ? "min-w-48 whitespace-pre-wrap" : "whitespace-nowrap"}`}>
                        {popupEnabled && field.name === "family_id" ? (
                          <button
                            type="button"
                            className="text-left font-medium text-teal-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-teal-700"
                            aria-haspopup="dialog"
                          >
                            <HighlightText text={text} query={q} />
                          </button>
                        ) : monthColumns.has(field.name) && text !== "—" ? (
                          <span className="inline-flex min-w-8 items-center justify-center rounded-sm bg-[#dce4df] px-1.5 py-0.5 font-mono text-xs font-medium text-[#134235]">
                            <HighlightText text={text} query={q} />
                          </span>
                        ) : (
                          <HighlightText text={text} query={q} />
                        )}
                      </td>
                      );
                    })}
                    <td className="px-3 py-2">
                      <RowActions moduleKey={editModule} id={id} kbId={row.kb_id ? String(row.kb_id) : undefined} detail={listModule === publicModule.key ? publicModule.detail : undefined} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {!result.ok || result.rows.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white px-3 py-10 text-center text-sm text-slate-500">
            {result.ok ? "Tidak ada data untuk ditampilkan." : "Data tidak dapat dimuat."}
          </p>
        ) : (
          result.rows.map((row, index) => {
            const id = String(row.id);
            return (
              <article key={id} data-kb-id={popupEnabled ? id : undefined} className={`rounded-xl border border-slate-200 bg-white p-4 ${popupEnabled ? "cursor-pointer" : ""}`}>
                <p className="mb-2 text-xs text-slate-500">No. {from + index + 1}</p>
                <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 text-sm">
                  {columns.map((field) => {
                    const text = publicDisplayValue(row, field);
                    return (
                    <div key={field.name} className="contents">
                      <dt className="text-slate-500">{field.label}</dt>
                      <dd className="break-words text-right text-slate-900">
                        {popupEnabled && field.name === "family_id" ? (
                          <button type="button" className="font-medium text-teal-800 underline-offset-2 hover:underline" aria-haspopup="dialog">
                            <HighlightText text={text} query={q} />
                          </button>
                        ) : (
                          <HighlightText text={text} query={q} />
                        )}
                      </dd>
                    </div>
                    );
                  })}
                </dl>
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <RowActions moduleKey={editModule} id={id} kbId={row.kb_id ? String(row.kb_id) : undefined} detail={listModule === publicModule.key ? publicModule.detail : undefined} />
                </div>
              </article>
            );
          })
        )}
      </div>

      {totalPages > 1 ? (
        <nav aria-label="Navigasi halaman" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={buildQuery(listPath, { ...current, halaman: String(page - 1) })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">
              Sebelumnya
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-600">Halaman {page} dari {totalPages}</span>
          {page < totalPages ? (
            <Link href={buildQuery(listPath, { ...current, halaman: String(page + 1) })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">
              Berikutnya
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      </LoadingRegion>
    </section>
  );

  return popupEnabled ? <KbRowPopup people={people}>{listContent}</KbRowPopup> : listContent;
}

function definitionPath(publicModule: PublicModule) {
  return publicListPath(publicModule.key);
}

function RowActions({
  moduleKey,
  id,
  kbId,
  detail,
}: {
  moduleKey: string;
  id: string;
  kbId?: string;
  detail?: PublicModule["detail"];
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {detail ? (
        <Link href={`/data/${moduleKey}/${id}`} className="inline-flex h-8 items-center rounded-md border border-slate-200 px-3 text-xs font-medium hover:bg-slate-50">
          Detail
        </Link>
      ) : null}
      {moduleKey === "families" ? (
        <Link href={kbId ? `/data/kb/${kbId}/ubah` : `/data/kb/baru?family_id=${id}`} className="inline-flex h-8 items-center rounded-md border border-slate-200 px-3 text-xs font-medium hover:bg-slate-50">
          Kesertaan KB
        </Link>
      ) : null}
      {moduleKey === "kb" ? (
        <button type="button" aria-haspopup="dialog" className="inline-flex h-8 items-center rounded-md bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800">
          Ubah
        </button>
      ) : (
        <Link href={`/data/${moduleKey}/${id}/ubah`} className="inline-flex h-8 items-center rounded-md bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800">
          Ubah
        </Link>
      )}
    </div>
  );
}
