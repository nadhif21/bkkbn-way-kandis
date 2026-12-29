import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { areaOptions, cadreOptions, loadPeriodContext, loadPeriods, resolvePeriod, teamOptions } from "@/lib/periods/data";
import { monthFormValues, periodModule, usesPeriod } from "@/lib/periods/modules";
import { RecordForm } from "@/components/admin/record-form";
import { ErrorNotice } from "@/components/admin/notice";
import { requireAdministrator } from "@/lib/auth/administrator";
import { UUID_PATTERN } from "@/lib/modules/definitions";
import { fetchAllRows, loadReferenceOptions } from "@/lib/modules/references";
import type { FieldOption, ModuleDefinition, ReferenceName } from "@/lib/modules/types";
import { createClient } from "@/lib/supabase/server";
import { describeDatabaseError } from "@/lib/supabase/errors";

type EditorProps = {
  definition: ModuleDefinition;
  recordId: string | null;
  searchParams: Record<string, string | string[] | undefined>;
};

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function toInputValue(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

export async function RecordEditor({ definition: baseDefinition, recordId, searchParams }: EditorProps) {
  await requireAdministrator();

  if (recordId !== null && !UUID_PATTERN.test(recordId)) notFound();

  const supabase = await createClient();
  const periods = await loadPeriods(supabase);
  if (periods && !usesPeriod(baseDefinition.key)) redirect(baseDefinition.path);
  let period = periods ? resolvePeriod(periods, searchParams.tahun ?? searchParams.report_year) : null;
  let definition = periods ? periodModule(baseDefinition, period?.structure) : baseDefinition;
  const initialValues: Record<string, string> = {};
  let loadError: string | null = null;

  if (recordId) {
    const { data, error } = await supabase
      .from(definition.table)
      .select("*")
      .eq("id", recordId)
      .maybeSingle();
    if (error) loadError = describeDatabaseError(error);
    else if (!data) notFound();
    else {
      const row = data as Record<string, unknown>;
      if (periods && period) {
        if (definition.key === "kb") period = resolvePeriod(periods, String(row.report_year));
        if (definition.key === "acceptors") period = resolvePeriod(periods, String(row.period_year));
        if (definition.key === "tpk") period = resolvePeriod(periods, String(row.reporting_date).slice(0, 4));
        definition = periodModule(baseDefinition, period.structure);
        if (definition.key === "families") {
          const membership = await supabase
            .from("period_families")
            .select("area_id")
            .eq("period_year", period.year)
            .eq("family_id", recordId)
            .maybeSingle();
          if (membership.error) loadError = describeDatabaseError(membership.error);
          else if (!membership.data) notFound();
          else row.area_id = membership.data.area_id;
        }
      }
      for (const field of definition.fields) {
        initialValues[field.name] = toInputValue(row[field.name]);
      }
      Object.assign(initialValues, monthFormValues(definition.fields, initialValues));
    }
  } else {
    for (const field of definition.fields) {
      const preset = param(searchParams[field.name]);
      if (preset && field.type === "reference" && UUID_PATTERN.test(preset)) {
        initialValues[field.name] = preset;
      } else if (preset && field.name === "report_year" && /^\d{4}$/.test(preset)) {
        initialValues[field.name] = preset;
      }
    }
    if (definition.parentFilter) {
      const parent = param(searchParams[definition.parentFilter.param]);
      if (parent && UUID_PATTERN.test(parent)) {
        initialValues[definition.parentFilter.column] = parent;
      }
    }
  }

  const requestedReturn = param(searchParams.kembali);
  const returnTo =
    requestedReturn && requestedReturn.startsWith("/admin/") && !requestedReturn.startsWith("//")
      ? requestedReturn
      : period
        ? `${definition.path}?tahun=${period.year}`
        : definition.path;

  const referenceOptions: Record<string, FieldOption[]> = {};
  const references = new Set(
    definition.fields
      .filter((field) => field.type === "reference" && field.reference)
      .map((field) => field.reference as ReferenceName),
  );
  if (period) {
    const year = period.year;
    const context = await loadPeriodContext(supabase, year);
    for (const reference of references) {
      if (reference === "cadres") referenceOptions[reference] = cadreOptions(context);
      if (reference === "tpk_teams") referenceOptions[reference] = teamOptions(context);
      if (reference === "areas") referenceOptions[reference] = areaOptions(context);
      if (reference === "sub_family_records") {
        const { rows } = await fetchAllRows<{ id: string; husband_name: string; wife_name: string; area_label: string | null; cadre_name: string | null }>(
          (from, to) =>
            supabase
              .from("period_family_view")
              .select("id, husband_name, wife_name, area_label, cadre_name")
              .eq("period_year", year)
              .order("wife_name")
              .order("id")
              .range(from, to),
        );
        referenceOptions[reference] = rows.map((row) => ({
          value: row.id,
          label: [`${row.husband_name} / ${row.wife_name}`, row.area_label, row.cadre_name ? `Kader ${row.cadre_name}` : null]
            .filter(Boolean)
            .join(" · "),
        }));
      }
    }
  } else {
    for (const reference of references) {
      const includeIds = definition.fields
        .filter((field) => field.reference === reference)
        .map((field) => initialValues[field.name])
        .filter(Boolean);
      referenceOptions[reference] = await loadReferenceOptions(supabase, reference, includeIds);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <Link href={returnTo} className="text-sm text-muted-foreground hover:text-foreground">
          ← Kembali ke {definition.title}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {recordId ? "Ubah" : "Tambah"} {definition.singular}
        </h1>
        {period ? (
          <p className="mt-2 inline-flex rounded-full bg-[#dce4df] px-3 py-1 text-xs font-semibold text-[#134235]">
            Periode {period.year}
          </p>
        ) : null}
      </div>
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
        {loadError ? (
          <ErrorNotice message={loadError} />
        ) : (
          <RecordForm
            moduleKey={definition.key}
            recordId={recordId}
            fields={definition.fields}
            initialValues={initialValues}
            referenceOptions={referenceOptions}
            cancelHref={returnTo}
            returnTo={returnTo}
            periodYear={period?.year}
          />
        )}
      </div>
    </div>
  );
}
