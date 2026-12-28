import type { ModuleDefinition } from "@/lib/modules/types";

export function periodModule(definition: ModuleDefinition): ModuleDefinition {
  if (definition.key === "families") {
    return {
      ...definition,
      fields: [
        {
          name: "area_id",
          label: "RT / LK",
          type: "reference",
          reference: "areas",
          list: true,
          help: "Kader pendamping mengikuti kader yang ditugaskan pada RT/LK ini di periode tersebut.",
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
  return definition;
}

export function usesPeriod(key: string) {
  return ["tpk", "acceptors", "families", "kb"].includes(key);
}
