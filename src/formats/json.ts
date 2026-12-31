import { SCHEMA_VERSION, type DocumentSnapshot, type IdeaNode } from '../core/index.ts';
import { checkedDocument } from './checked-document.ts';
import {
  failure,
  withoutByteOrderMark,
  type DecodeResult,
  type DocumentCodec,
  type EncodeResult,
} from './codec.ts';

/** The native format. It keeps everything that a document has. */
export const jsonCodec: DocumentCodec = { decode, encode };

function decode(source: string): DecodeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(withoutByteOrderMark(source));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return failure('invalid-syntax', `This is not valid JSON. ${reason}`);
  }
  if (typeof parsed !== 'object' || parsed === null || !Object.hasOwn(parsed, 'schemaVersion')) {
    return failure('unsupported-version', 'This JSON is not a BrainTornado document.');
  }
  const { schemaVersion, ...data } = parsed as Record<string, unknown>;
  if (schemaVersion !== SCHEMA_VERSION) {
    const version = JSON.stringify(schemaVersion).slice(0, 20);
    const message = `Format version ${version} is not supported, only version ${SCHEMA_VERSION}.`;
    return failure('unsupported-version', message);
  }
  return checkedDocument(data, []);
}

/** Fields and nodes always come in the same order, so that files can be compared line by line. */
function encode(document: DocumentSnapshot): EncodeResult {
  const { documentId, rootId, presentation, nodes } = document.toData();
  const file = {
    schemaVersion: SCHEMA_VERSION,
    documentId,
    rootId,
    ...(presentation && { presentation }),
    nodes: Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, inOrder(node)])),
  };
  return { ok: true, text: `${JSON.stringify(file, null, 2)}\n`, diagnostics: [] };
}

function inOrder({ id, title, notes, metadata, references, children }: IdeaNode): IdeaNode {
  return {
    id,
    title,
    ...(notes !== undefined && { notes }),
    ...(metadata && { metadata }),
    ...(references && { references }),
    children,
  };
}
