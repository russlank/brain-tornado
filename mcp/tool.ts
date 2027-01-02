interface About {
  readonly description?: string;
  readonly optional?: true;
}
interface TextField extends About {
  readonly type: 'string';
  readonly enum?: readonly string[];
}
interface NumberField extends About {
  readonly type: 'integer';
  readonly minimum?: number;
}
interface SwitchField extends About {
  readonly type: 'boolean';
}
/** Never empty. */
interface ListField extends About {
  readonly type: 'array';
  readonly items: Field;
}
interface GroupField extends About {
  readonly type: 'object';
  readonly properties: Fields;
}
type Field = TextField | NumberField | SwitchField | ListField | GroupField;
type Fields = { readonly [name: string]: Field };

type Value<F extends Field> = F extends { readonly enum: readonly (infer Choice)[] }
  ? Choice
  : F extends { readonly type: 'array'; readonly items: infer Item extends Field }
    ? readonly Value<Item>[]
    : F extends { readonly type: 'object'; readonly properties: infer P extends Fields }
      ? Values<P>
      : {
          string: string;
          integer: number;
          boolean: boolean;
          array: never;
          object: never;
        }[F['type']];
type Values<F extends Fields> = {
  readonly [Name in keyof F]:
    Value<F[Name]> | (F[Name] extends { readonly optional: true } ? undefined : never);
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
  return {
    description: {
      name,
      title,
      description,
      inputSchema: schemaOf({ type: 'object', properties: fields }),
      annotations: {
        readOnlyHint: effect === 'reads',
        destructiveHint: effect === 'changes',
        openWorldHint: false,
      },
    },
    run(input) {
      if (!isGroup(input)) throw new Error('The arguments are missing.');
      checkGroup(fields, input, '');
      return run(input as Values<F>);
    },
  };
}

function schemaOf(described: Field): object {
  // Undefined stays out of the JSON, and the group around the field tells it with `required`.
  const field = { ...described, optional: undefined };
  if (field.type === 'array') return { ...field, minItems: 1, items: schemaOf(field.items) };
  if (field.type !== 'object') return field;
  const all = Object.entries(field.properties);
  return {
    ...field,
    properties: Object.fromEntries(all.map(([name, inner]) => [name, schemaOf(inner)])),
    required: all.filter(([, { optional }]) => !optional).map(([name]) => name),
    additionalProperties: false,
  };
}

/** The path leads to the group, for example `changes[2].`, and is empty for the arguments themselves. */
function checkGroup(fields: Fields, group: Readonly<Record<string, unknown>>, path: string): void {
  for (const name of Object.keys(group)) {
    if (!Object.hasOwn(fields, name)) throw new Error(`There is no argument "${path}${name}".`);
  }
  for (const [name, field] of Object.entries(fields)) {
    const value = group[name];
    if (value !== undefined) check(field, value, path + name);
    else if (!field.optional) throw new Error(`The argument "${path}${name}" is missing.`);
  }
}

function check(field: Field, value: unknown, path: string): void {
  const refuse = (rule: string) => {
    throw new Error(`The argument "${path}" must be ${rule}.`);
  };
  switch (field.type) {
    case 'array':
      if (!Array.isArray(value) || value.length === 0) return refuse('a list with entries');
      value.forEach((item, index) => check(field.items, item, `${path}[${index}]`));
      return;
    case 'object':
      if (!isGroup(value)) return refuse('of the type object');
      return checkGroup(field.properties, value, `${path}.`);
    case 'integer': {
      const { minimum = -Infinity } = field;
      const limit = minimum === -Infinity ? '' : ` of at least ${minimum}`;
      if (!Number.isSafeInteger(value) || (value as number) < minimum) {
        refuse(`of the type integer${limit}`);
      }
      return;
    }
    default:
      if (typeof value !== field.type) refuse(`of the type ${field.type}`);
      if (field.type === 'string' && field.enum?.includes(value as string) === false) {
        refuse(`one of: ${field.enum.join(', ')}`);
      }
  }
}

function isGroup(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
