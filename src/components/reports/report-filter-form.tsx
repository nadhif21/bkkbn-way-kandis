"use client";

import { useState } from "react";
import { RealtimeFilterForm } from "@/components/ui/realtime-filter-form";
import { periodTerms, type PeriodStructure } from "@/lib/periods/shared";
import {
  MONTH_NAMES,
  REPORT_TYPES,
  isReportType,
  reportTypeLabel,
  reportUsesFilter,
  type ReportType,
} from "@/lib/reports/types";

type Option = { value: string; label: string };

export function ReportFilterForm({
  values,
  cadres,
  teams,
  variant,
  signers,
  periods,
}: {
  values: Record<string, string>;
  cadres: Option[];
  teams: Option[];
  variant: "public" | "admin";
  signers?: { pkkbd: string; plkb: string };
  periods?: { year: number; is_active: boolean; structure?: PeriodStructure }[];
}) {
  const initialType = isReportType(values.jenis) ? values.jenis : "kesertaan-kb";
  const [type, setType] = useState<ReportType>(initialType);
  const [month, setMonth] = useState(values.bulan || "");
  const [cadre, setCadre] = useState(values.kader || "");
  const [pkkbdSigner, setPkkbdSigner] = useState<string>();
  const [plkbSigner, setPlkbSigner] = useState<string>();
  const [knownSigners, setKnownSigners] = useState(signers);
  const [year, setYear] = useState(values.tahun || "");
  const [signersYear, setSignersYear] = useState(values.tahun || "");
  if (periods && signersYear !== (values.tahun || "")) {
    setSignersYear(values.tahun || "");
    setYear(values.tahun || "");
    setKnownSigners(signers);
  } else if (signers && (signers.pkkbd !== knownSigners?.pkkbd || signers.plkb !== knownSigners?.plkb)) {
    setKnownSigners(signers);
  }
  const structure = periods?.find((period) => String(period.year) === year)?.structure;
  const terms = periodTerms(structure);
  const switchingYear = Boolean(periods) && year !== (values.tahun || "");
  const showMonth = reportUsesFilter(type, "month") && (type !== "kesertaan-kb" || !cadre);
  const showSigners = type === "kesertaan-kb" && !cadre;
  const signerFields = [
    { name: "nama_pkkbd", label: `Nama ${terms.leader}`, value: pkkbdSigner ?? knownSigners?.pkkbd, onChange: setPkkbdSigner },
    { name: "nama_plkb", label: "Nama PLKB", value: plkbSigner ?? knownSigners?.plkb, onChange: setPlkbSigner },
  ];

  const inputClass =
    variant === "public"
      ? "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
      : "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm";
  const labelClass =
    variant === "public"
      ? "mb-1 block text-xs font-medium text-slate-600"
      : "mb-1 block text-xs font-medium text-muted-foreground";
  const showRange = type === "tpk" && month === "rentang";

  return (
    <RealtimeFilterForm
      className={
        variant === "public"
          ? "grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden"
          : "grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden"
      }
    >
      <div>
        <label htmlFor="jenis" className={labelClass}>Jenis laporan</label>
        <select
          id="jenis"
          name="jenis"
          value={type}
          onChange={(event) => {
            if (isReportType(event.target.value)) setType(event.target.value);
          }}
          className={inputClass}
        >
          {REPORT_TYPES.map((item) => (
            <option key={item.value} value={item.value}>{reportTypeLabel(item.value, structure)}</option>
          ))}
        </select>
      </div>

      {periods && variant === "public" ? (
        <div>
          <span className={labelClass}>Periode</span>
          <p className="flex h-10 items-center rounded-lg bg-[#eff5ef] px-3 text-sm font-semibold text-[#134235]">
            {values.tahun}
          </p>
        </div>
      ) : periods ? (
        <div>
          <label htmlFor="tahun" className={labelClass}>Periode</label>
          <select
            id="tahun"
            name="tahun"
            value={year}
            onChange={(event) => {
              setYear(event.target.value);
              setCadre("");
              setPkkbdSigner(undefined);
              setPlkbSigner(undefined);
              const form = event.currentTarget.form;
              for (const name of ["kader", "tim", "nama_pkkbd", "nama_plkb"]) {
                const field = form?.elements.namedItem(name);
                if (field instanceof HTMLSelectElement) field.value = "";
                if (field instanceof HTMLInputElement) field.disabled = true;
              }
            }}
            className={inputClass}
          >
            {periods.map((period) => (
              <option key={period.year} value={period.year}>
                {period.year}
                {period.is_active ? " (aktif)" : ""}
              </option>
            ))}
          </select>
        </div>
      ) : reportUsesFilter(type, "year") ? (
        <div>
          <label htmlFor="tahun" className={labelClass}>Tahun</label>
          <input
            id="tahun"
            name="tahun"
            inputMode="numeric"
            defaultValue={values.tahun || String(new Date().getFullYear())}
            className={inputClass}
          />
        </div>
      ) : null}

      {showMonth ? (
        <div>
          <label htmlFor="bulan" className={labelClass}>Bulan</label>
          <select
            id="bulan"
            name="bulan"
            value={type !== "tpk" && month === "rentang" ? "" : month}
            onChange={(event) => setMonth(event.target.value)}
            className={inputClass}
          >
            <option value="">{type === "kesertaan-kb" ? "Bulan terakhir yang terisi" : "Seluruh tahun"}</option>
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index + 1}>{name}</option>
            ))}
            {type === "tpk" ? <option value="rentang">Rentang bulan</option> : null}
          </select>
        </div>
      ) : null}

      {showRange ? (
        <>
          <div>
            <label htmlFor="bulan_dari" className={labelClass}>Dari bulan</label>
            <select id="bulan_dari" name="bulan_dari" defaultValue={values.bulan_dari || "1"} className={inputClass}>
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bulan_sampai" className={labelClass}>Sampai bulan</label>
            <select id="bulan_sampai" name="bulan_sampai" defaultValue={values.bulan_sampai || "12"} className={inputClass}>
              {MONTH_NAMES.map((name, index) => (
                <option key={name} value={index + 1}>{name}</option>
              ))}
            </select>
          </div>
        </>
      ) : null}

      {reportUsesFilter(type, "rt") ? (
        <div>
          <label htmlFor="rt" className={labelClass}>RT</label>
          <input id="rt" name="rt" defaultValue={values.rt || ""} maxLength={20} placeholder="Semua RT" className={inputClass} />
        </div>
      ) : null}

      {reportUsesFilter(type, "cadre", structure) ? (
        <div>
          <label htmlFor="kader" className={labelClass}>{terms.cadre}</label>
          <select
            id="kader"
            name="kader"
            value={cadre}
            onChange={(event) => setCadre(event.target.value)}
            className={inputClass}
          >
            <option value="">Semua kader</option>
            {cadres.map((cadre) => (
              <option key={cadre.value} value={cadre.value}>{cadre.label}</option>
            ))}
          </select>
        </div>
      ) : null}

      {reportUsesFilter(type, "team") ? (
        <div>
          <label htmlFor="tim" className={labelClass}>{terms.team}</label>
          <select key={periods ? values.tahun : "tim"} id="tim" name="tim" defaultValue={values.tim || ""} className={inputClass}>
            <option value="">{terms.isNew ? "Semua pendamping" : "Semua tim"}</option>
            {teams.map((team) => (
              <option key={team.value} value={team.value}>{team.label}</option>
            ))}
          </select>
        </div>
      ) : null}

      {signerFields.map((field) => (
        <div key={field.name} className={showSigners ? "lg:col-span-2" : "hidden"}>
          <label htmlFor={field.name} className={labelClass}>{field.label}</label>
          <input
            id={field.name}
            name={field.value === undefined || switchingYear ? undefined : field.name}
            disabled={switchingYear}
            data-keep-empty=""
            value={field.value ?? ""}
            onChange={(event) => field.onChange(event.target.value)}
            maxLength={100}
            placeholder={field.label}
            className={inputClass}
          />
        </div>
      ))}
    </RealtimeFilterForm>
  );
}
