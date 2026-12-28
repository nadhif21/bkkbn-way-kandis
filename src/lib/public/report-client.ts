import type { SupabaseClient } from "@supabase/supabase-js";
import { publicClientKey } from "./client-key";

type Row = Record<string, unknown>;

type Dataset = {
  ok: boolean;
  message?: string;
  period_year?: number;
  report_settings: Row | null;
  signature_settings: Row[];
  cadres: Row[];
  tpk_teams: Row[];
  tpk_assistance_records: Row[];
  acceptors: Row[];
  sub_family_records: Row[];
  sub_kb_records: Row[];
};

function indexById(rows: Row[]) {
  return new Map(rows.map((row) => [String(row.id), row]));
}

function attach(dataset: Dataset, table: string, rows: Row[]): Row[] {
  const cadres = indexById(dataset.cadres);
  const cadreOf = (id: unknown) => {
    if (!id) return null;
    const cadre = cadres.get(String(id));
    return {
      name: cadre?.name ?? null,
      rt_number: cadre?.rt_number ?? null,
      environment: cadre?.environment ?? null,
    };
  };

  switch (table) {
    case "tpk_assistance_records": {
      const teams = indexById(dataset.tpk_teams);
      return rows.map((row) => ({
        ...row,
        team: row.team_id ? { team_number: teams.get(String(row.team_id))?.team_number ?? null } : null,
        cadre: cadreOf(row.cadre_id),
      }));
    }
    case "acceptors":
      return rows.map((row) => ({
        ...row,
        cadre: cadreOf(row.cadre_id),
      }));
    case "sub_family_records":
      return rows.map((row) => ({
        ...row,
        cadre: cadreOf(row.cadre_id),
        kb: dataset.sub_kb_records.filter((item) => item.family_id === row.id),
      }));
    case "sub_kb_records": {
      const families = indexById(dataset.sub_family_records);
      return rows.flatMap((row) => {
        const family = families.get(String(row.family_id));
        if (!family) return [];
        return [{
          ...row,
          family: {
            ...family,
            cadre: cadreOf(family.cadre_id),
          },
        }];
      });
    }
    default:
      return rows;
  }
}

type Filter = { column: string; op: "eq" | "gte" | "lte"; value: unknown };

function valueAt(row: Row, column: string) {
  return column.split(".").reduce<unknown>((current, key) => {
    if (current && typeof current === "object") return (current as Row)[key];
    return undefined;
  }, row);
}

class Query implements PromiseLike<{ data: unknown; error: null; count: number }> {
  private filters: Filter[] = [];
  private orders: { column: string; ascending: boolean }[] = [];
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private limitCount: number | null = null;
  private single = false;

  constructor(private rows: Row[]) {}

  select() {
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, op: "eq", value });
    return this;
  }

  gte(column: string, value: unknown) {
    this.filters.push({ column, op: "gte", value });
    return this;
  }

  lte(column: string, value: unknown) {
    this.filters.push({ column, op: "lte", value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  range(from: number, to: number) {
    this.rangeFrom = from;
    this.rangeTo = to;
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  maybeSingle() {
    this.single = true;
    return this;
  }

  private execute() {
    let rows = this.rows.filter((row) =>
      this.filters.every((filter) => {
        const value = valueAt(row, filter.column);
        if (filter.op === "eq") return String(value ?? "") === String(filter.value ?? "") || value === filter.value;
        if (value === null || value === undefined) return false;
        if (filter.op === "gte") return String(value) >= String(filter.value);
        return String(value) <= String(filter.value);
      }),
    );
    if (this.orders.length > 0) {
      rows = [...rows].sort((a, b) => {
        for (const order of this.orders) {
          const av = valueAt(a, order.column);
          const bv = valueAt(b, order.column);
          const comparison = String(av ?? "").localeCompare(String(bv ?? ""), "id", { numeric: true });
          if (comparison !== 0) return order.ascending ? comparison : -comparison;
        }
        return 0;
      });
    }
    const count = rows.length;
    if (this.rangeFrom !== null && this.rangeTo !== null) rows = rows.slice(this.rangeFrom, this.rangeTo + 1);
    if (this.limitCount !== null) rows = rows.slice(0, this.limitCount);
    return { data: this.single ? rows[0] ?? null : rows, error: null, count };
  }

  then<TResult1 = { data: unknown; error: null; count: number }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null; count: number }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

export async function createPublicReportClient(
  supabase: SupabaseClient,
): Promise<{ client: SupabaseClient; periodYear: number | null } | { error: string }> {
  const { data, error } = await supabase.rpc("public_report_dataset", {
    p_client_key: await publicClientKey(),
  });
  if (error) {
    return {
      error:
        error.code === "PGRST202"
          ? "Laporan publik belum tersedia di database. Migration akses publik belum diterapkan."
          : "Laporan tidak dapat dimuat saat ini.",
    };
  }
  const dataset = data as Dataset;
  if (!dataset?.ok) return { error: dataset?.message ?? "Laporan tidak dapat dimuat." };

  const tables: Record<string, Row[]> = {
    report_settings: dataset.report_settings ? [dataset.report_settings] : [],
    signature_settings: dataset.signature_settings.map((row) => ({ ...row, is_active: true })),
    cadres: dataset.cadres,
    tpk_teams: dataset.tpk_teams,
  };

  const client = {
    from(table: string) {
      if (table in tables) return new Query(tables[table]);
      const source = (dataset as unknown as Record<string, Row[]>)[table];
      if (!Array.isArray(source)) return new Query([]);
      return new Query(attach(dataset, table, source));
    },
    storage: supabase.storage,
  };

  return { client: client as unknown as SupabaseClient, periodYear: dataset.period_year ?? null };
}
