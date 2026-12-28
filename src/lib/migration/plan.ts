import {
  DB_MONTH_COLUMNS,
  LEGACY_MONTH_COLUMNS,
  SOURCE_LABELS,
  ageGroup,
  clean,
  contentSignature,
  familyKey,
  field,
  isBlankRow,
  keyOf,
  mapKbMethod,
  mapReason,
  parseCount,
  parseDecimal,
  parseLegacyDate,
  parseMonthName,
  parseOptionalInteger,
  timestampYear,
  type LegacyIssue,
  type LegacyRow,
  type LegacySource,
} from "./legacy";

export type LegacyData = Partial<Record<LegacySource, LegacyRow[]>>;

export type PlannedCadre = { name: string };
export type PlannedTeam = { teamNumber: string };

export type PlannedTpk = {
  sourceRow: number;
  teamNumber: string;
  reporting_date: string;
  target: string | null;
  target_count: number;
  at_risk_count: number;
  assisted_count: number;
  intervention: string | null;
  frequency: string | null;
  funding_source: string | null;
  assistance_actor: string | null;
  data_source: string | null;
  notes: string | null;
};

export type PlannedAcceptor = {
  sourceRow: number;
  cadreName: string | null;
  acceptor_name: string;
  nik: string | null;
  phone: string | null;
  age: number | null;
  children_count: number | null;
  husband_name: string | null;
  contraceptive_method: string | null;
  installation_location: string | null;
  installation_date: string | null;
};

export type PlannedFamily = {
  key: string;
  sourceRows: number[];
  cadreName: string | null;
  husband_name: string;
  wife_name: string;
  wife_birth_date: string | null;
  notes: string | null;
  kb: {
    pus_age_group: string | null;
    months: (string | null)[];
    reason_not_kb: string | null;
    counseling: string | null;
    notes: string | null;
  };
};

export type PlannedChild = {
  sourceRow: number;
  child_name: string;
  nik: string | null;
  gender: string | null;
  birth_date: string;
  mother_name: string | null;
  father_name: string | null;
  address: string | null;
  rt_number: string | null;
  notes: string | null;
  growth: {
    measurement_date: string;
    weight_kg: number | null;
    height_cm: number | null;
    head_circumference_cm: number | null;
    notes: string | null;
  } | null;
};

export type PlannedPregnancy = {
  sourceRow: number;
  mother_name: string;
  nik: string | null;
  birth_date: string | null;
  husband_name: string | null;
  address: string | null;
  rt_number: string | null;
  pregnancy_number: number | null;
  children_count: number | null;
  estimated_delivery_date: string | null;
  status: string;
  notes: string | null;
  checkup: {
    checkup_date: string;
    gestational_age_weeks: number | null;
    weight_kg: number | null;
    notes: string | null;
  } | null;
};

export type MigrationPlan = {
  reportYear: number;
  cadres: PlannedCadre[];
  teams: PlannedTeam[];
  tpk: PlannedTpk[];
  acceptors: PlannedAcceptor[];
  families: PlannedFamily[];
  children: PlannedChild[];
  pregnancies: PlannedPregnancy[];
  issues: LegacyIssue[];
  sourceCounts: { source: string; rows: number; blank: number; candidates: number; planned: number; held: number }[];
};

const nullable = (value: unknown) => clean(value) || null;

function teamNumberOf(value: unknown) {
  return clean(value).replace(/^tim\s*/i, "").trim();
}

function planTpk(rows: LegacyRow[], reportYear: number, issues: LegacyIssue[]) {
  const source = SOURCE_LABELS.tpk;
  const planned: PlannedTpk[] = [];
  const teams = new Set<string>();
  let blank = 0;
  let held = 0;
  const signatures = new Map<string, number[]>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (isBlankRow(row)) {
      blank += 1;
      return;
    }
    const teamNumber = teamNumberOf(field(row, "Nomor Tim"));
    const month = parseMonthName(field(row, "Bulan"));
    if (!teamNumber || !month) {
      held += 1;
      issues.push({
        source,
        row: rowNumber,
        field: !teamNumber ? "Nomor Tim" : "Bulan",
        value: clean(!teamNumber ? field(row, "Nomor Tim") : field(row, "Bulan")),
        issue: "Nomor tim atau bulan tidak dapat dibaca.",
        action: "ditahan untuk pemeriksaan",
      });
      return;
    }

    const yearFromTimestamp = timestampYear(field(row, "Timestamp"));
    const year = yearFromTimestamp ?? reportYear;
    if (!yearFromTimestamp) {
      issues.push({
        source,
        row: rowNumber,
        field: "Timestamp",
        value: clean(field(row, "Timestamp")),
        issue: `Tahun tidak tersedia pada sumber; digunakan tahun laporan ${reportYear}.`,
        action: "diimpor dengan penyesuaian",
      });
    }

    const target = parseCount(field(row, "Jumlah Sasaran"));
    const risk = parseCount(field(row, "Jumlah Beresiko Stunting"));
    const assisted = parseCount(field(row, "Jumlah Mendapat Pendampingan"));
    for (const [name, result] of [
      ["Jumlah Sasaran", target],
      ["Jumlah Beresiko Stunting", risk],
      ["Jumlah Mendapat Pendampingan", assisted],
    ] as const) {
      if (result.issue) {
        issues.push({
          source,
          row: rowNumber,
          field: name,
          value: clean(field(row, name)),
          issue: result.issue,
          action: "diimpor dengan penyesuaian",
        });
      }
    }

    issues.push({
      source,
      row: rowNumber,
      field: "Bulan",
      value: clean(field(row, "Bulan")),
      issue: "Sumber hanya mencatat bulan; tanggal pelaporan disimpan sebagai tanggal 1 bulan tersebut.",
      action: "diimpor dengan penyesuaian",
    });

    const signature = contentSignature(row);
    signatures.set(signature, [...(signatures.get(signature) ?? []), rowNumber]);
    teams.add(teamNumber);
    planned.push({
      sourceRow: rowNumber,
      teamNumber,
      reporting_date: `${year}-${String(month).padStart(2, "0")}-01`,
      target: nullable(field(row, "Sasaran")),
      target_count: target.value,
      at_risk_count: risk.value,
      assisted_count: assisted.value,
      intervention: nullable(field(row, "Pendampingan / Intervensi Yang Diberikan")),
      frequency: nullable(field(row, "Frekuensi")),
      funding_source: nullable(field(row, "Sumber Pendanaan Untuk Intervensi")),
      assistance_actor: nullable(field(row, "Pelaku Pendampingan")),
      data_source: nullable(field(row, "Sumber Data")),
      notes: nullable(field(row, "Keterangan")),
    });
  });

  for (const rowNumbers of signatures.values()) {
    if (rowNumbers.length > 1) {
      for (const rowNumber of rowNumbers) {
        issues.push({
          source,
          row: rowNumber,
          field: "Seluruh kolom",
          value: `Baris ${rowNumbers.join(", ")}`,
          issue: "Isi baris sama dengan baris lain. Semua baris tetap diimpor karena dapat merupakan kegiatan yang berbeda.",
          action: "diimpor dengan penyesuaian",
        });
      }
    }
  }

  return {
    planned,
    teams: [...teams].sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
    count: { source, rows: rows.length, blank, candidates: rows.length - blank, planned: planned.length, held },
  };
}

function planAcceptors(rows: LegacyRow[], reportYear: number, issues: LegacyIssue[]) {
  const source = SOURCE_LABELS.akseptor;
  const planned: PlannedAcceptor[] = [];
  let blank = 0;
  let held = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (isBlankRow(row)) {
      blank += 1;
      return;
    }
    const name = clean(field(row, "Nama Akseptor"));
    if (!name) {
      held += 1;
      issues.push({
        source,
        row: rowNumber,
        field: "Nama Akseptor",
        value: "",
        issue: "Nama akseptor kosong.",
        action: "ditahan untuk pemeriksaan",
      });
      return;
    }

    const age = parseOptionalInteger(field(row, "Usia"), 150);
    const children = parseOptionalInteger(field(row, "Jumlah Anak"), 50);
    for (const [fieldName, result] of [
      ["Usia", age],
      ["Jumlah Anak", children],
    ] as const) {
      if (result.issue) {
        issues.push({
          source,
          row: rowNumber,
          field: fieldName,
          value: clean(field(row, fieldName)),
          issue: result.issue,
          action: "diimpor dengan penyesuaian",
        });
      }
    }

    const monthText = clean(field(row, "Bulan Pemasangan"));
    const month = parseMonthName(monthText);
    const exactDate = parseLegacyDate(monthText);
    const year = timestampYear(field(row, "Timestamp")) ?? reportYear;
    let installationDate: string | null = exactDate;
    if (!installationDate && month) {
      installationDate = `${year}-${String(month).padStart(2, "0")}-01`;
      issues.push({
        source,
        row: rowNumber,
        field: "Bulan Pemasangan",
        value: monthText,
        issue: `Sumber hanya mencatat bulan; tanggal pemasangan disimpan sebagai 1 ${monthText} ${year}.`,
        action: "diimpor dengan penyesuaian",
      });
    } else if (!installationDate && monthText) {
      issues.push({
        source,
        row: rowNumber,
        field: "Bulan Pemasangan",
        value: monthText,
        issue: "Bulan pemasangan tidak dikenal; tanggal pemasangan dikosongkan.",
        action: "diimpor dengan penyesuaian",
      });
    }

    const nik = nullable(field(row, "NIK"));
    if (nik && !/^\d{16}$/.test(nik)) {
      issues.push({
        source,
        row: rowNumber,
        field: "NIK",
        value: `${nik.length} karakter`,
        issue: "NIK tidak terdiri dari 16 digit. Nilai tetap disimpan sesuai sumber.",
        action: "diimpor dengan penyesuaian",
      });
    }

    planned.push({
      sourceRow: rowNumber,
      cadreName: nullable(field(row, "Nama Kader")),
      acceptor_name: name,
      nik,
      phone: nullable(field(row, "No. HP")),
      age: age.value,
      children_count: children.value,
      husband_name: nullable(field(row, "Nama Suami")),
      contraceptive_method: nullable(field(row, "Alat Kontrasepsi")),
      installation_location: nullable(field(row, "Tempat Pemasangan")),
      installation_date: installationDate,
    });
  });

  const nikCounts = new Map<string, number[]>();
  for (const item of planned) {
    if (item.nik) nikCounts.set(item.nik, [...(nikCounts.get(item.nik) ?? []), item.sourceRow]);
  }
  for (const rowNumbers of nikCounts.values()) {
    if (rowNumbers.length > 1) {
      for (const rowNumber of rowNumbers) {
        issues.push({
          source,
          row: rowNumber,
          field: "NIK",
          value: `Baris ${rowNumbers.join(", ")}`,
          issue: "NIK digunakan pada lebih dari satu baris. Semua baris tetap diimpor.",
          action: "diimpor dengan penyesuaian",
        });
      }
    }
  }

  return {
    planned,
    count: { source, rows: rows.length, blank, candidates: rows.length - blank, planned: planned.length, held },
  };
}

function planFamilies(kbRows: LegacyRow[], kerjaRows: LegacyRow[], issues: LegacyIssue[]) {
  const source = SOURCE_LABELS.kb;
  const groups = new Map<string, { row: LegacyRow; rowNumber: number }[]>();
  let blank = 0;

  kbRows.forEach((row, index) => {
    if (isBlankRow(row)) {
      blank += 1;
      return;
    }
    const key = familyKey(row);
    groups.set(key, [...(groups.get(key) ?? []), { row, rowNumber: index + 2 }]);
  });

  if (kerjaRows.length > 0) {
    const differences = new Map<string, number>();
    const length = Math.max(kbRows.length, kerjaRows.length);
    for (let index = 0; index < length; index += 1) {
      const left = kbRows[index] ?? {};
      const right = kerjaRows[index] ?? {};
      const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
      for (const key of keys) {
        if (key.trim() === "Timestamp") continue;
        if (clean(left[key]) !== clean(right[key])) {
          differences.set(key.trim(), (differences.get(key.trim()) ?? 0) + 1);
          issues.push({
            source: `${SOURCE_LABELS.kerja} dibanding ${SOURCE_LABELS.kb}`,
            row: index + 2,
            field: key.trim(),
            value: `Data Kerja: ${clean(right[key]) || "(kosong)"} | Kesertaan KB: ${clean(left[key]) || "(kosong)"}`,
            issue: "Nilai kedua sumber berbeda. Impor menggunakan sumber Kesertaan KB.",
            action: "diimpor dengan penyesuaian",
          });
        }
      }
    }
    if (kerjaRows.length !== kbRows.length) {
      issues.push({
        source: SOURCE_LABELS.kerja,
        row: 0,
        field: "Jumlah baris",
        value: `${kerjaRows.length} / ${kbRows.length}`,
        issue: "Jumlah baris Data Kerja dan Kesertaan KB berbeda.",
        action: "ditahan untuk pemeriksaan",
      });
    }
  }

  const families: PlannedFamily[] = [];
  let held = 0;
  let candidates = 0;

  for (const [key, entries] of groups) {
    candidates += entries.length;
    const first = entries[0].row;
    const husband = clean(field(first, "Nama KK"));
    const wife = clean(field(first, "Nama Istri"));
    if (!husband || !wife) {
      held += entries.length;
      for (const entry of entries) {
        issues.push({
          source,
          row: entry.rowNumber,
          field: !husband ? "Nama KK" : "Nama Istri",
          value: "",
          issue: "Nama KK atau nama istri kosong sehingga keluarga tidak dapat diidentifikasi.",
          action: "ditahan untuk pemeriksaan",
        });
      }
      continue;
    }

    if (entries.length > 1) {
      const signatures = new Set(entries.map((entry) => contentSignature(entry.row)));
      if (signatures.size > 1) {
        held += entries.length;
        for (const entry of entries) {
          issues.push({
            source,
            row: entry.rowNumber,
            field: "Nama KK / Nama Istri / Tanggal Lahir Istri",
            value: `Baris ${entries.map((item) => item.rowNumber).join(", ")}`,
            issue: "Identitas keluarga muncul lebih dari sekali dengan isi berbeda. Seluruh baris kelompok ini ditahan agar tidak ada nilai yang dipilih secara otomatis.",
            action: "ditahan untuk pemeriksaan",
          });
        }
        continue;
      }
      for (const entry of entries.slice(1)) {
        issues.push({
          source,
          row: entry.rowNumber,
          field: "Nama KK / Nama Istri / Tanggal Lahir Istri",
          value: `Baris ${entries.map((item) => item.rowNumber).join(", ")}`,
          issue: `Duplikat identik dari baris ${entries[0].rowNumber}; diimpor satu kali.`,
          action: "dilewati",
        });
      }
    }

    const rowNumber = entries[0].rowNumber;
    const birthText = clean(field(first, "Tanggal Lahir Istri"));
    const birthDate = parseLegacyDate(field(first, "Tanggal Lahir Istri"));
    if (birthText && !birthDate) {
      issues.push({
        source,
        row: rowNumber,
        field: "Tanggal Lahir Istri",
        value: birthText,
        issue: "Tanggal lahir tidak dapat dibaca dan dikosongkan. Nilai asli disimpan pada catatan keluarga.",
        action: "diimpor dengan penyesuaian",
      });
    } else if (birthDate && Number(birthDate.slice(0, 4)) < 1930) {
      issues.push({
        source,
        row: rowNumber,
        field: "Tanggal Lahir Istri",
        value: birthText,
        issue: "Tahun lahir tidak lazim untuk data PUS. Nilai tetap disimpan dan perlu diperiksa.",
        action: "diimpor dengan penyesuaian",
      });
    }

    const group = ageGroup(first);
    if (group.count > 1) {
      issues.push({
        source,
        row: rowNumber,
        field: "Kelompok umur",
        value: group.value ?? "",
        issue: "Lebih dari satu kelompok umur ditandai. Semua tanda disimpan.",
        action: "diimpor dengan penyesuaian",
      });
    }

    const months = LEGACY_MONTH_COLUMNS.map((column, monthIndex) => {
      const mapped = mapKbMethod(field(first, column));
      if (mapped.issue) {
        issues.push({
          source,
          row: rowNumber,
          field: column,
          value: clean(field(first, column)),
          issue: mapped.issue,
          action: "diimpor dengan penyesuaian",
        });
      }
      void monthIndex;
      return mapped.value;
    });

    const reason = mapReason(field(first, "ALASAN TIDAK KB"));
    if (reason.issue) {
      issues.push({
        source,
        row: rowNumber,
        field: "ALASAN TIDAK KB",
        value: clean(field(first, "ALASAN TIDAK KB")),
        issue: reason.issue,
        action: "diimpor dengan penyesuaian",
      });
    }

    const notes: string[] = [];
    if (birthText && !birthDate) notes.push(`Tanggal lahir istri pada sumber: ${birthText}`);

    families.push({
      key,
      sourceRows: entries.map((entry) => entry.rowNumber),
      cadreName: nullable(field(first, "Nama kader")),
      husband_name: husband,
      wife_name: wife,
      wife_birth_date: birthDate,
      notes: notes.length ? notes.join("; ") : null,
      kb: {
        pus_age_group: group.value,
        months,
        reason_not_kb: reason.value,
        counseling: nullable(field(first, "PENYULUHAN")),
        notes: nullable(field(first, "KETERANGAN")),
      },
    });
  }

  void DB_MONTH_COLUMNS;
  return {
    families,
    count: {
      source,
      rows: kbRows.length,
      blank,
      candidates,
      planned: families.reduce((sum, family) => sum + family.sourceRows.length, 0),
      held,
    },
  };
}

function findHeader(row: LegacyRow, candidates: string[]) {
  for (const candidate of candidates) {
    const value = field(row, candidate);
    if (value !== undefined && clean(value)) return value;
  }
  return undefined;
}

function genderOf(value: unknown) {
  const text = keyOf(value);
  if (!text) return null;
  if (text.startsWith("l")) return "L";
  if (text.startsWith("p")) return "P";
  return null;
}

function planPendataan(rows: LegacyRow[], issues: LegacyIssue[]) {
  const source = SOURCE_LABELS.pendataan;
  const children: PlannedChild[] = [];
  const pregnancies: PlannedPregnancy[] = [];
  let blank = 0;
  let held = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (isBlankRow(row)) {
      blank += 1;
      return;
    }
    const category = keyOf(field(row, "PILIH PERTANYAAN"));
    const timestamp = parseLegacyDate(field(row, "Timestamp"));
    const hasChildColumns = ["Jenis Kelamin", "Anak keberapa", "BB saat ini", "Berat Badan lahir"].some(
      (name) => field(row, name) !== undefined,
    );
    const isPregnancy = category.includes("hamil");
    const isChild = category.includes("baduta") || category.includes("balita") || (!category && hasChildColumns && !isPregnancy);

    if (isPregnancy) {
      const mother = clean(findHeader(row, ["NAMA IBU", "Nama Ibu Hamil", "Nama Ibu"]));
      if (!mother) {
        held += 1;
        issues.push({ source, row: rowNumber, field: "NAMA IBU", value: "", issue: "Nama ibu hamil kosong.", action: "ditahan untuk pemeriksaan" });
        return;
      }
      const weeks = parseOptionalInteger(findHeader(row, ["Umur Kandungan", "Usia Kehamilan"]), 45);
      const statusText = keyOf(findHeader(row, ["Status", "Status Kehamilan"]));
      const status = ["hamil", "melahirkan", "selesai", "lainnya"].includes(statusText) ? statusText : "hamil";
      const extras = Object.entries(row)
        .filter(([key, value]) => !["Timestamp", "PILIH PERTANYAAN"].includes(key.trim()) && clean(value))
        .map(([key, value]) => `${key.trim()}: ${clean(value)}`)
        .join("; ");
      pregnancies.push({
        sourceRow: rowNumber,
        mother_name: mother,
        nik: nullable(findHeader(row, ["NIK IBU", "NIK"])),
        birth_date: parseLegacyDate(findHeader(row, ["Tanggal Lahir Ibu"])),
        husband_name: nullable(findHeader(row, ["Nama Suami"])),
        address: nullable(findHeader(row, ["Alamat"])),
        rt_number: nullable(findHeader(row, ["RT"])),
        pregnancy_number: parseOptionalInteger(findHeader(row, ["Kehamilan ke", "Kehamilan Ke-"]), 30).value,
        children_count: parseOptionalInteger(findHeader(row, ["Jumlah Anak"]), 30).value,
        estimated_delivery_date: parseLegacyDate(findHeader(row, ["Perkiraan Persalinan", "HPL"])),
        status,
        notes: extras ? `Data sumber lama: ${extras}`.slice(0, 2000) : null,
        checkup:
          timestamp && weeks.value !== null
            ? { checkup_date: timestamp, gestational_age_weeks: weeks.value, weight_kg: parseDecimal(findHeader(row, ["Berat Badan"])), notes: null }
            : null,
      });
      return;
    }

    if (isChild) {
      const mother = nullable(findHeader(row, ["NAMA IBU", "Nama Ibu"]));
      const childName = clean(findHeader(row, ["NAMA ANAK", "Nama Anak", "Nama Baduta", "Nama Balita"]));
      const birthDate = parseLegacyDate(findHeader(row, ["Tanggal Lahir", "Tanggal Lahir Anak"]));
      if (!childName) {
        held += 1;
        issues.push({
          source,
          row: rowNumber,
          field: "Nama Anak",
          value: mother ? `Ibu: ${mother}` : "",
          issue: "Sumber tidak mencantumkan nama anak. Baris ditahan karena nama anak wajib dan tidak boleh dibuat dari nama ibu.",
          action: "ditahan untuk pemeriksaan",
        });
        return;
      }
      if (!birthDate) {
        held += 1;
        issues.push({
          source,
          row: rowNumber,
          field: "Tanggal Lahir",
          value: clean(findHeader(row, ["Tanggal Lahir", "Tanggal Lahir Anak"])),
          issue: "Tanggal lahir anak wajib dan tidak dapat dibaca.",
          action: "ditahan untuk pemeriksaan",
        });
        return;
      }

      const extras = ["JENIS KB", "Umur Kandungan", "Anak keberapa", "Berat Badan lahir", "Panjang lahir", "Lingkar kepala lahir", "ASI Eksklusif", "usia saat ini", "NOMOR HP IBU"]
        .filter((name) => clean(field(row, name)))
        .map((name) => `${name}: ${clean(field(row, name))}`)
        .join("; ");
      const weight = parseDecimal(field(row, "BB saat ini"));
      const height = parseDecimal(field(row, "Tinggi saat ini"));
      const head = parseDecimal(field(row, "Lingkar kepala saat ini"));
      const hasMeasurement = weight !== null || height !== null || head !== null;

      if (hasMeasurement && !timestamp) {
        issues.push({
          source,
          row: rowNumber,
          field: "Timestamp",
          value: "",
          issue: "Tanggal pengukuran tidak tersedia sehingga riwayat pengukuran tidak dibuat. Nilai pengukuran disimpan pada catatan anak.",
          action: "diimpor dengan penyesuaian",
        });
      }

      const measurementNote = hasMeasurement && !timestamp
        ? `Pengukuran pada sumber: BB ${clean(field(row, "BB saat ini")) || "-"}, TB ${clean(field(row, "Tinggi saat ini")) || "-"}, LK ${clean(field(row, "Lingkar kepala saat ini")) || "-"}`
        : "";

      children.push({
        sourceRow: rowNumber,
        child_name: childName,
        nik: nullable(findHeader(row, ["NIK ANAK", "NIK Anak"])),
        gender: genderOf(field(row, "Jenis Kelamin")),
        birth_date: birthDate,
        mother_name: mother,
        father_name: nullable(findHeader(row, ["Nama Ayah"])),
        address: nullable(findHeader(row, ["Alamat"])),
        rt_number: nullable(findHeader(row, ["RT"])),
        notes: [extras ? `Data sumber lama: ${extras}` : "", measurementNote].filter(Boolean).join("; ").slice(0, 2000) || null,
        growth:
          hasMeasurement && timestamp
            ? { measurement_date: timestamp, weight_kg: weight, height_cm: height, head_circumference_cm: head, notes: "Migrasi data lama" }
            : null,
      });
      return;
    }

    held += 1;
    issues.push({
      source,
      row: rowNumber,
      field: "PILIH PERTANYAAN",
      value: clean(field(row, "PILIH PERTANYAAN")),
      issue: "Kategori baris tidak dikenal.",
      action: "ditahan untuk pemeriksaan",
    });
  });

  return {
    children,
    pregnancies,
    count: {
      source,
      rows: rows.length,
      blank,
      candidates: rows.length - blank,
      planned: children.length + pregnancies.length,
      held,
    },
  };
}

export function buildMigrationPlan(data: LegacyData, reportYear: number): MigrationPlan {
  const issues: LegacyIssue[] = [];
  const sourceCounts: MigrationPlan["sourceCounts"] = [];

  const tpk = planTpk(data.tpk ?? [], reportYear, issues);
  const acceptors = planAcceptors(data.akseptor ?? [], reportYear, issues);
  const families = planFamilies(data.kb ?? [], data.kerja ?? [], issues);
  // Pendataan Baduta/Balita dan Ibu Hamil sudah dihapus dari aplikasi dan tidak ikut dimigrasikan.
  const pendataan = planPendataan([], issues);

  if (data.tpk) sourceCounts.push(tpk.count);
  if (data.akseptor) sourceCounts.push(acceptors.count);
  if (data.kb) sourceCounts.push(families.count);
  if (data.kerja) {
    const blank = data.kerja.filter(isBlankRow).length;
    sourceCounts.push({
      source: SOURCE_LABELS.kerja,
      rows: data.kerja.length,
      blank,
      candidates: data.kerja.length - blank,
      planned: 0,
      held: 0,
    });
  }
  const cadreNames = new Map<string, string>();
  for (const name of [
    ...acceptors.planned.map((item) => item.cadreName),
    ...families.families.map((item) => item.cadreName),
  ]) {
    if (name && !cadreNames.has(keyOf(name))) cadreNames.set(keyOf(name), name);
  }

  return {
    reportYear,
    cadres: [...cadreNames.values()].sort((a, b) => a.localeCompare(b, "id")).map((name) => ({ name })),
    teams: tpk.teams.map((teamNumber) => ({ teamNumber })),
    tpk: tpk.planned,
    acceptors: acceptors.planned,
    families: families.families,
    children: pendataan.children,
    pregnancies: pendataan.pregnancies,
    issues,
    sourceCounts,
  };
}
