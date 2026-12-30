import type { DocumentCodec } from '../codec.ts';
import { decodeMarkdown } from './decode.ts';
import { encodeMarkdown } from './encode.ts';

/** An outline as Markdown, for exchange with other programs. It has only titles and notes. */
export const markdownCodec: DocumentCodec = { decode: decodeMarkdown, encode: encodeMarkdown };
