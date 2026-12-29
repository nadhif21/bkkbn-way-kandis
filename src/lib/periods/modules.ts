import type { ModuleDefinition } from "@/lib/modules/types";
import { periodTerms } from "./shared";

export function periodModule(definition: ModuleDefinition, structure?: unknown): ModuleDefinition {
  const terms = periodTerms(structure);
  if (definition.key === "families") {
    return {
      ...definition,
      title: terms.isNew ? `Data Kerja ${terms.cadreGroup}` : definition.title,
      fields: [
        {
          name: "area_id",
          label: "RT / LK",
          type: "reference",
          reference: "areas",
          list: true,
          help: terms.isNew
            ? `${terms.cadre} mengikuti kader yang ditugaskan pada RT/LK ini di periode tersebut.`
            : "Kader pendamping mengikuti kader yang ditugaskan pada RT/LK ini di periode tersebut.",
        },
        ...definition.fields.filter((field) => !["cadre_id", "environment", "rt_number"].includes(field.name)),
      ],
    };
  }
  if (definition.key === "kb") {
    return {
      ...definition,
      fields: definition.fields.filter((field) => field.name !== "report_year"),
    };
  }
  if (terms.isNew && definition.key === "tpk") {
    return {
      ...definition,
      title: terms.assistanceTitle,
      description: "Catatan pendampingan kelompok sasaran oleh Pendamping KRS.",
      fields: definition.fields
        .filter((field) => field.name !== "cadre_id")
        .map((field) => (field.name === "team_id" ? { ...field, label: terms.team } : field)),
    };
  }
  if (terms.isNew && definition.key === "acceptors") {
    return {
      ...definition,
      description: `Data akseptor ${terms.cadreGroup} Kelurahan Way Kandis.`,
      fields: definition.fields.map((field) => (field.name === "cadre_id" ? { ...field, label: terms.cadre } : field)),
    };
  }
  if (terms.isNew && definition.key === "cadres") {
    return {
      ...definition,
      title: `Master Data ${terms.cadre}`,
      description: `Daftar ${terms.cadre} beserta wilayah RT/LK yang ditugaskan pada periode ini.`,
    };
  }
  if (terms.isNew && definition.key === "tpk-teams") {
    return {
      ...definition,
      title: `Master Data ${terms.team}`,
      singular: terms.team,
      description: `Daftar ${terms.team} per orang beserta wilayah RT/LK yang ditugaskan pada periode ini.`,
    };
  }
  return definition;
}

export function usesPeriod(key: string) {
  return ["tpk", "acceptors", "families", "kb"].includes(key);
}
