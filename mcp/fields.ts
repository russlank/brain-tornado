/** Fields that several tools have. */
export const file = {
  type: 'string',
  description: 'Path of the .braintornado file.',
} as const;

/** The id of an idea. */
export const id = { type: 'string' } as const;

/** Says more about a field, or something else. */
export function described<F extends object>(field: F, description: string) {
  return { ...field, description };
}

export function optional<F extends object>(field: F) {
  return { ...field, optional: true } as const;
}
