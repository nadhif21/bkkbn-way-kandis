export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "integer"
  | "date"
  | "month"
  | "select"
  | "boolean"
  | "reference"
  | "kb-code";

export type FieldOption = {
  value: string;
  label: string;
  cadre?: string | null;
};

export type FieldDefinition = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  reference?: ReferenceName;
  min?: number;
  max?: number;
  exclusiveMin?: boolean;
  maxLength?: number;
  help?: string;
  list?: boolean;
  searchable?: boolean;
  defaultValue?: string;
};

export type ReferenceName =
  | "cadres"
  | "tpk_teams"
  | "sub_family_records"
  | "areas";

export type ModuleKey =
  | "cadres"
  | "tpk-teams"
  | "tpk"
  | "acceptors"
  | "families"
  | "kb";

export type ModuleDefinition = {
  key: ModuleKey;
  table: string;
  path: string;
  title: string;
  singular: string;
  description: string;
  fields: FieldDefinition[];
  orderBy: { column: string; ascending: boolean }[];
  select: string;
  softDelete?: boolean;
  parentFilter?: { column: string; param: string; label: string };
  defaultFilters?: { column: string; value: string | boolean | null; operator?: "eq" | "is" }[];
};
