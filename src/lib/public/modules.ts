import { modules } from "@/lib/modules/definitions";
import type { ModuleDefinition, ModuleKey } from "@/lib/modules/types";

export type PublicModuleKey = Exclude<ModuleKey, "cadres" | "tpk-teams">;

export type PublicModule = {
  key: PublicModuleKey;
  definition: ModuleDefinition;
  division: "tpk" | "sub";
  cardTitle: string;
  identityLabel: string;
  identityHint: string;
  detail?: { history: PublicModuleKey; param: string; title: string };
};

export const publicModules: Record<PublicModuleKey, PublicModule> = {
  tpk: {
    key: "tpk",
    definition: modules.tpk,
    division: "tpk",
    cardTitle: "Jumlah Pendampingan Kelompok Sasaran",
    identityLabel: "Sasaran",
    identityHint: "Ketik sasaran yang tercatat pada data ini. Jika sasaran kosong, ketik nomor tim, misalnya “Tim 1”.",
  },
  acceptors: {
    key: "acceptors",
    definition: modules.acceptors,
    division: "sub",
    cardTitle: "Data Akseptor Sub PPKBD Kelurahan Way Kandis",
    identityLabel: "Nama akseptor",
    identityHint: "Ketik nama akseptor yang tercatat pada data ini.",
  },
  families: {
    key: "families",
    definition: modules.families,
    division: "sub",
    cardTitle: "Input Data Kerja SUB PPKBD",
    identityLabel: "Nama istri",
    identityHint: "Ketik nama istri yang tercatat pada data ini.",
  },
  kb: {
    key: "kb",
    definition: modules.kb,
    division: "sub",
    cardTitle: "Input KESERTAAN KB/BULAN",
    identityLabel: "Nama istri",
    identityHint: "Ketik nama istri pada keluarga yang tercatat untuk data kesertaan KB ini.",
  },
};

export function getPublicModule(key: string): PublicModule | undefined {
  return Object.prototype.hasOwnProperty.call(publicModules, key)
    ? publicModules[key as PublicModuleKey]
    : undefined;
}

export const publicDivisions = [
  { value: "tpk", label: "TPK - Tim Pendamping Keluarga" },
  { value: "sub", label: "SUB - Sub Tim" },
] as const;

export function publicListPath(key: PublicModuleKey) {
  return `/data/${key}`;
}

export function publicFields(definition: ModuleDefinition, editing: boolean) {
  return definition.fields.filter((field) => {
    if (editing && definition.key === "kb" && (field.name === "family_id" || field.name === "report_year")) return false;
    return true;
  });
}