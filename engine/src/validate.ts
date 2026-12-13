// Small JSON-schema checker for tool inputs. Tools are declared strict, so the
// API already enforces the schema; this is the engine's own check before any
// tool touches a client's systems.

import type { JSONSchema } from "./types.ts";

export function validate(value: unknown, schema: JSONSchema, path = "input"): string[] {
  const errors: string[] = [];
  if (schema.enum && !schema.enum.includes(value as string | number)) {
    errors.push(`${path} must be one of ${schema.enum.join(", ")}`);
    return errors;
  }
  switch (schema.type) {
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return [`${path} must be an object`];
      }
      const obj = value as Record<string, unknown>;
      for (const key of schema.required ?? []) {
        if (obj[key] === undefined) errors.push(`${path}.${key} is required`);
      }
      for (const [key, v] of Object.entries(obj)) {
        const sub = schema.properties?.[key];
        if (!sub) {
          if (schema.additionalProperties === false) errors.push(`${path}.${key} is not allowed`);
          continue;
        }
        errors.push(...validate(v, sub, `${path}.${key}`));
      }
      break;
    }
    case "array":
      if (!Array.isArray(value)) return [`${path} must be an array`];
      if (schema.items) value.forEach((v, i) => errors.push(...validate(v, schema.items!, `${path}[${i}]`)));
      break;
    case "string":
      if (typeof value !== "string") errors.push(`${path} must be a string`);
      break;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) errors.push(`${path} must be a number`);
      break;
    case "integer":
      if (!Number.isInteger(value)) errors.push(`${path} must be an integer`);
      break;
    case "boolean":
      if (typeof value !== "boolean") errors.push(`${path} must be true or false`);
      break;
  }
  return errors;
}

/** Strict tool schemas need additionalProperties: false on every object. */
export function strictify(schema: JSONSchema): JSONSchema {
  const out: JSONSchema = { ...schema };
  if (out.type === "object") {
    out.additionalProperties = false;
    out.properties = Object.fromEntries(
      Object.entries(out.properties ?? {}).map(([k, v]) => [k, strictify(v)]),
    );
    out.required = out.required ?? [];
  }
  if (out.items) out.items = strictify(out.items);
  return out;
}
