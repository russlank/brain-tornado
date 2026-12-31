import { FORBIDDEN_KEY, isRecord, type JsonObject, type JsonValue } from './json.ts';
import type { Limits } from '../limits.ts';

/** Texts that the user writes. */
export type TextName = 'title' | 'notes' | 'label';

export interface ContentProblem {
  readonly code: 'invalid-content' | 'limit-exceeded';
  readonly message: string;
}

export function textProblem(
  name: TextName,
  value: unknown,
  limits: Limits,
): ContentProblem | undefined {
  if (typeof value !== 'string') {
    return { code: 'invalid-content', message: `The ${name} must be text.` };
  }
  const maximum = limits[`${name}Length`];
  if (value.length > maximum) {
    return { code: 'limit-exceeded', message: `The ${name} is longer than ${maximum} characters.` };
  }
  return undefined;
}

export function idProblem(value: unknown, limits: Limits): string | undefined {
  if (typeof value !== 'string' || value === '') return 'An ID must be non-empty text.';
  if (value.length > limits.idLength) return `An ID is longer than ${limits.idLength} characters.`;
  if (value === FORBIDDEN_KEY) return `"${FORBIDDEN_KEY}" is not allowed as an ID.`;
  return undefined;
}

export type JsonCopy =
  | { readonly value: JsonObject; readonly problem?: never }
  | { readonly value?: never; readonly problem: ContentProblem };

/** Checks and copies a JSON object; the copy is frozen and shares nothing with the input. */
export function copyJsonObject(name: string, input: unknown, limits: Limits): JsonCopy {
  let values = 0;
  let problem: ContentProblem | undefined;
  const fail = (code: ContentProblem['code'], message: string): null => {
    problem ??= { code, message };
    return null;
  };

  // Recursion is bounded by metadataDepth, which also stops circular input.
  const copy = (value: unknown, depth: number): JsonValue => {
    values += 1;
    if (problem) return null;
    if (depth > limits.metadataDepth || values > limits.metadataValues) {
      return fail('limit-exceeded', `The ${name} is too large or too deeply nested.`);
    }
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) {
      const items: JsonValue[] = [];
      for (const item of value) {
        items.push(copy(item, depth + 1));
        if (problem) return null;
      }
      return Object.freeze(items);
    }
    if (isRecord(value)) {
      const result: Record<string, JsonValue> = {};
      for (const [key, item] of Object.entries(value)) {
        if (key === FORBIDDEN_KEY) {
          return fail('invalid-content', `The ${name} contains the key "${FORBIDDEN_KEY}".`);
        }
        result[key] = copy(item, depth + 1);
        if (problem) return null;
      }
      return Object.freeze(result);
    }
    return fail('invalid-content', `The ${name} contains a value that JSON cannot represent.`);
  };

  if (!isRecord(input)) {
    return { problem: { code: 'invalid-content', message: `The ${name} must be a JSON object.` } };
  }
  const value = copy(input, 1) as JsonObject;
  return problem ? { problem } : { value };
}
