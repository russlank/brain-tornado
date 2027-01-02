interface Field {
  readonly type: 'string' | 'integer' | 'boolean';
  readonly description: string;
  readonly minimum?: number;
  readonly optional?: true;
}
type Fields = Readonly<Record<string, Field>>;
interface ValueTypes {
  string: string;
  integer: number;
  boolean: boolean;
}
type Values<F extends Fields> = {
  readonly [Name in keyof F]:
    ValueTypes[F[Name]['type']] | (F[Name] extends { readonly optional: true } ? undefined : never);
};

/** What the assistant learns about a tool, in the words of the protocol. */
export interface ToolDescription {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: object;
  readonly annotations: object;
}

export interface Tool {
  readonly description: ToolDescription;
  /** Returns the answer for the assistant, or throws an error that tells what to do differently. */
  run(input: unknown): string;
}

/** Defines a tool. Its fields are described once, for the assistant, for the check and for the types. */
export function defineTool<const F extends Fields>(
  definition: Pick<ToolDescription, 'name' | 'title' | 'description'> & {
    readonly effect: 'reads' | 'adds' | 'changes';
    readonly fields: F;
    readonly run: (values: Values<F>) => string;
  },
): Tool {
  const { name, title, description, effect, fields, run } = definition;
  const all = Object.entries<Field>(fields);
  return {
    description: {
      name,
      title,
      description,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(
          all.map(([field, { type, description, minimum }]) => [
            field,
            { type, description, ...(minimum !== undefined && { minimum }) },
          ]),
        ),
        required: all.filter(([, { optional }]) => !optional).map(([field]) => field),
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: effect === 'reads',
        destructiveHint: effect === 'changes',
        openWorldHint: false,
      },
    },
    run(input) {
      check(fields, input);
      return run(input as Values<F>);
    },
  };
}

function check(fields: Fields, input: unknown): void {
  if (typeof input !== 'object' || input === null) throw new Error('The arguments are missing.');
  for (const name of Object.keys(input)) {
    if (!Object.hasOwn(fields, name)) throw new Error(`There is no argument "${name}".`);
  }
  for (const [name, { type, minimum = -Infinity, optional }] of Object.entries(fields)) {
    const value = (input as Record<string, unknown>)[name];
    if (value === undefined) {
      if (optional) continue;
      throw new Error(`The argument "${name}" is missing.`);
    }
    const isRight =
      type === 'integer'
        ? Number.isSafeInteger(value) && (value as number) >= minimum
        : typeof value === type;
    if (isRight) continue;
    const limit = minimum === -Infinity ? '' : ` of at least ${minimum}`;
    throw new Error(`The argument "${name}" must be of the type ${type}${limit}.`);
  }
}
