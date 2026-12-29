import type { FieldDefinition, ModuleDefinition, ModuleKey } from "./types";

export const KB_CODES = [
  { value: "I", label: "I - IUD" },
  { value: "OW", label: "OW - MOW" },
  { value: "OP", label: "OP - MOP" },
  { value: "IP", label: "IP - Implan" },
  { value: "S", label: "S - Suntik" },
  { value: "P", label: "P - Pil" },
  { value: "K", label: "K - Kondom" },
];

export const KB_CODE_NAMES: Record<string, string> = {
  I: "IUD",
  OW: "MOW",
  OP: "MOP",
  IP: "Implan",
  S: "Suntik",
  P: "Pil",
  K: "Kondom",
};

export const REASONS_NOT_KB = [
  { value: "HAMIL", label: "HAMIL" },
  { value: "IAS", label: "IAS - Ingin anak segera" },
  { value: "IAT", label: "IAT - Ingin anak tunda" },
  { value: "TIA", label: "TIA - Tidak ingin anak" },
];

export const MONTHS = [
  { column: "jan", label: "Januari", short: "Jan" },
  { column: "feb", label: "Februari", short: "Feb" },
  { column: "mar", label: "Maret", short: "Mar" },
  { column: "apr", label: "April", short: "Apr" },
  { column: "mei", label: "Mei", short: "Mei" },
  { column: "jun", label: "Juni", short: "Jun" },
  { column: "jul", label: "Juli", short: "Jul" },
  { column: "ags", label: "Agustus", short: "Ags" },
  { column: "sep", label: "September", short: "Sep" },
  { column: "okt", label: "Oktober", short: "Okt" },
  { column: "nov", label: "November", short: "Nov" },
  { column: "des", label: "Desember", short: "Des" },
];

export const MONTH_OPTIONS = MONTHS.map((month, index) => ({
  value: String(index + 1),
  label: month.label,
}));

export const KRS_TARGETS = [
  { value: "Calon Pengantin", label: "Calon Pengantin" },
  { value: "PUS", label: "PUS" },
  { value: "Ibu Hamil", label: "Ibu Hamil" },
  { value: "Ibu Pasca Salin", label: "Ibu Pasca Salin" },
  { value: "Baduta", label: "Baduta" },
];

const cadreReference: FieldDefinition = {
  name: "cadre_id",
  label: "Kader",
  type: "reference",
  reference: "cadres",
  list: true,
};

const notes: FieldDefinition = {
  name: "notes",
  label: "Keterangan",
  type: "textarea",
  maxLength: 2000,
};

const active: FieldDefinition = {
  name: "is_active",
  label: "Status aktif",
  type: "boolean",
  defaultValue: "true",
  list: true,
};

const rtAndEnvironment: FieldDefinition[] = [
  { name: "environment", label: "Lingkungan", type: "text", maxLength: 150, list: true, searchable: true },
  { name: "rt_number", label: "RT", type: "text", maxLength: 20, list: true, searchable: true },
];

export const modules: Record<ModuleKey, ModuleDefinition> = {
  cadres: {
    key: "cadres",
    table: "cadres",
    path: "/admin/master/kader",
    title: "Master Data Kader",
    singular: "kader",
    description:
      "Data kader yang digunakan pada pendampingan dan pendataan. Kader tidak memiliki akun login. Penghapusan dilakukan secara lunak agar riwayat tetap tersimpan.",
    orderBy: [{ column: "name", ascending: true }],
    select: "*",
    softDelete: true,
    fields: [
      { name: "name", label: "Nama kader", type: "text", required: true, maxLength: 150, list: true, searchable: true },
      { name: "phone", label: "Nomor telepon", type: "text", maxLength: 30, list: true, searchable: true },
      { name: "address", label: "Alamat", type: "textarea", maxLength: 500, searchable: true },
      { name: "cadre_type", label: "Jenis kader", type: "text", maxLength: 100, list: true, searchable: true },
      { name: "rt_number", label: "RT", type: "text", maxLength: 20, list: true, searchable: true },
      { name: "environment", label: "Lingkungan (LK)", type: "text", maxLength: 150, list: true, searchable: true },
      active,
    ],
  },
  "tpk-teams": {
    key: "tpk-teams",
    table: "tpk_teams",
    path: "/admin/master/tim-tpk",
    title: "Master Data Tim TPK",
    singular: "tim TPK",
    description: "Daftar tim pendamping keluarga. Nomor tim harus unik untuk tim yang masih aktif.",
    orderBy: [{ column: "team_number", ascending: true }],
    select: "*",
    fields: [
      { name: "team_number", label: "Nomor tim", type: "text", required: true, maxLength: 50, list: true, searchable: true },
      { name: "description", label: "Deskripsi", type: "textarea", maxLength: 500, list: true, searchable: true },
      active,
    ],
  },
  tpk: {
    key: "tpk",
    table: "tpk_assistance_records",
    path: "/admin/tpk",
    title: "Pendampingan TPK",
    singular: "catatan pendampingan",
    description: "Catatan pendampingan kelompok sasaran oleh Tim Pendamping Keluarga.",
    orderBy: [{ column: "reporting_date", ascending: false }],
    select: "*, team:tpk_teams(team_number), cadre:cadres(name)",
    fields: [
      { name: "team_id", label: "Tim TPK", type: "reference", reference: "tpk_teams", required: true, list: true },
      { ...cadreReference },
      { name: "reporting_date", label: "Tanggal pelaporan", type: "date", required: true, list: true },
      { name: "target", label: "Sasaran", type: "text", maxLength: 150, list: true, searchable: true },
      { name: "target_count", label: "Jumlah sasaran", type: "integer", min: 0, defaultValue: "0", list: true },
      { name: "at_risk_count", label: "Jumlah berisiko stunting", type: "integer", min: 0, defaultValue: "0", list: true },
      { name: "assisted_count", label: "Jumlah mendapat pendampingan", type: "integer", min: 0, defaultValue: "0", list: true },
      { name: "intervention", label: "Pendampingan / intervensi", type: "textarea", maxLength: 2000, searchable: true },
      { name: "frequency", label: "Frekuensi", type: "text", maxLength: 150 },
      { name: "funding_source", label: "Sumber pendanaan", type: "text", maxLength: 200, searchable: true },
      { name: "assistance_actor", label: "Pelaku pendampingan", type: "text", maxLength: 200, searchable: true },
      { name: "data_source", label: "Sumber data", type: "text", maxLength: 200 },
      notes,
    ],
  },
  acceptors: {
    key: "acceptors",
    table: "acceptors",
    path: "/admin/sub/akseptor",
    title: "Data Akseptor KB",
    singular: "akseptor",
    description: "Data akseptor KB Sub PPKBD Kelurahan Way Kandis.",
    orderBy: [{ column: "acceptor_name", ascending: true }],
    select: "*, cadre:cadres(name)",
    fields: [
      cadreReference,
      { name: "acceptor_name", label: "Nama akseptor", type: "text", required: true, maxLength: 150, list: true, searchable: true },
      { name: "nik", label: "NIK", type: "text", maxLength: 32, list: true, searchable: true, help: "NIK disimpan sebagai teks. NIK yang sama boleh digunakan lebih dari satu kali." },
      { name: "phone", label: "Nomor HP", type: "text", maxLength: 30, list: true, searchable: true },
      { name: "age", label: "Usia", type: "integer", min: 0, max: 150, list: true },
      { name: "children_count", label: "Jumlah anak", type: "integer", min: 0, max: 50, list: true },
      { name: "husband_name", label: "Nama suami", type: "text", maxLength: 150, list: true, searchable: true },
      { name: "contraceptive_method", label: "Alat kontrasepsi", type: "text", maxLength: 100, list: true, searchable: true },
      { name: "installation_location", label: "Tempat pemasangan", type: "text", maxLength: 200, list: true, searchable: true },
      { name: "installation_date", label: "Tanggal pemasangan", type: "date", list: true },
    ],
  },
  families: {
    key: "families",
    table: "sub_family_records",
    path: "/admin/sub/data-kerja",
    title: "Data Kerja SUB PPKBD",
    singular: "data keluarga",
    description: "Identitas keluarga atau pasangan usia subur (PUS). Catatan kesertaan KB tahunan dikelola pada menu Kesertaan KB.",
    orderBy: [{ column: "wife_name", ascending: true }],
    select: "*, cadre:cadres(name)",
    fields: [
      cadreReference,
      { name: "husband_name", label: "Nama suami / KK", type: "text", required: true, maxLength: 150, list: true, searchable: true },
      { name: "wife_name", label: "Nama istri", type: "text", required: true, maxLength: 150, list: true, searchable: true },
      { name: "wife_birth_date", label: "Tanggal lahir istri", type: "date", list: true },
      { name: "family_card_number", label: "Nomor kartu keluarga", type: "text", maxLength: 32, searchable: true },
      { name: "nik_husband", label: "NIK suami", type: "text", maxLength: 32, searchable: true },
      { name: "nik_wife", label: "NIK istri", type: "text", maxLength: 32, searchable: true },
      { name: "address", label: "Alamat", type: "textarea", maxLength: 500, searchable: true },
      ...rtAndEnvironment,
      { name: "is_pus", label: "Pasangan usia subur", type: "boolean", defaultValue: "true", list: true },
      notes,
    ],
  },
  kb: {
    key: "kb",
    table: "sub_kb_records",
    path: "/admin/sub/kesertaan-kb",
    title: "Kesertaan KB per Bulan",
    singular: "catatan kesertaan KB",
    description:
      "Kesertaan KB setiap keluarga per tahun. Satu keluarga hanya memiliki satu catatan untuk satu tahun laporan.",
    orderBy: [
      { column: "report_year", ascending: false },
      { column: "created_at", ascending: false },
    ],
    select:
      "*, family:sub_family_records(husband_name, wife_name, rt_number, environment, cadre:cadres(name))",
    fields: [
      { name: "family_id", label: "Keluarga", type: "reference", reference: "sub_family_records", required: true, list: true },
      { name: "report_year", label: "Tahun laporan", type: "integer", required: true, min: 1900, max: 2200, list: true },
      {
        name: "pus_age_group",
        label: "Kelompok usia PUS",
        type: "text",
        maxLength: 50,
        list: true,
        help: "Diisi sesuai kelompok usia pada laporan, misalnya <20 TH, 20-30 TH, atau > 30 TH.",
      },
      ...MONTHS.map<FieldDefinition>((month) => ({
        name: month.column,
        label: month.label,
        type: "kb-code",
        options: KB_CODES,
        list: true,
      })),
      { name: "reason_not_kb", label: "Alasan tidak KB", type: "select", options: REASONS_NOT_KB, list: true },
      { name: "counseling", label: "Penyuluhan", type: "textarea", maxLength: 1000, list: true, searchable: true },
      { ...notes, list: true, searchable: true },
    ],
  },
};

export function getModule(key: string): ModuleDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(modules, key)
    ? modules[key as ModuleKey]
    : undefined;
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
