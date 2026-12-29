import { KB_CODES, UUID_PATTERN } from "./definitions";
import type { FieldDefinition, ModuleDefinition } from "./types";

export type ValidationResult = {
  values: Record<string, unknown>;
  errors: Record<string, string>;
};

const kbCodeValues = new Set(KB_CODES.map((code) => code.value));

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateField(
  field: FieldDefinition,
  raw: FormDataEntryValue | null,
): { value: unknown; error?: string } {
  const text = typeof raw === "string" ? raw.trim() : "";

  if (field.type === "boolean") {
    return { value: text === "true" || text === "on" };
  }

  if (!text) {
    if (field.required) {
      return { value: null, error: `${field.label} wajib diisi.` };
    }
    if (field.type === "integer" && field.defaultValue !== undefined) {
      return { value: Number(field.defaultValue) };
    }
    return { value: null };
  }

  if (field.maxLength && text.length > field.maxLength) {
    return { value: text, error: `${field.label} maksimal ${field.maxLength} karakter.` };
  }

  switch (field.type) {
    case "integer":
    case "number": {
      const normalized = field.type === "number" ? text.replace(",", ".") : text;
      if (field.type === "integer" && !/^-?\d+$/.test(normalized)) {
        return { value: text, error: `${field.label} harus berupa bilangan bulat.` };
      }
      const number = Number(normalized);
      if (!Number.isFinite(number)) {
        return { value: text, error: `${field.label} harus berupa angka.` };
      }
      if (field.min !== undefined) {
        if (field.exclusiveMin ? number <= field.min : number < field.min) {
          return {
            value: number,
            error: field.exclusiveMin
              ? `${field.label} harus lebih besar dari ${field.min}.`
              : `${field.label} tidak boleh kurang dari ${field.min}.`,
          };
        }
      }
      if (field.max !== undefined && number > field.max) {
        return { value: number, error: `${field.label} tidak boleh lebih dari ${field.max}.` };
      }
      if (field.type === "number" && !/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
        return { value: number, error: `${field.label} maksimal memiliki dua angka desimal.` };
      }
      return { value: number };
    }
    case "date":
      return isValidDate(text)
        ? { value: text }
        : { value: text, error: `${field.label} harus berupa tanggal yang valid.` };
    case "month": {
      if (!/^(1[0-2]|[1-9])$/.test(text)) {
        return { value: text, error: `${field.label} harus dipilih dari Januari sampai Desember.` };
      }
      return { value: String(Number(text)) };
    }
    case "select": {
      const allowed = field.options?.some((option) => option.value === text);
      return allowed
        ? { value: text }
        : { value: text, error: `${field.label} memiliki nilai yang tidak dikenal.` };
    }
    case "kb-code":
      return kbCodeValues.has(text)
        ? { value: text }
        : { value: text, error: `${field.label} harus memakai kode KB yang berlaku.` };
    case "reference":
      return UUID_PATTERN.test(text)
        ? { value: text }
        : { value: text, error: `${field.label} tidak valid.` };
    default:
      return { value: text };
  }
}

export function validateModuleForm(
  definition: ModuleDefinition,
  formData: FormData,
): ValidationResult {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const field of definition.fields) {
    const result = validateField(field, formData.get(field.name));
    values[field.name] = result.value;
    if (result.error) errors[field.name] = result.error;
  }

  return { values, errors };
}
