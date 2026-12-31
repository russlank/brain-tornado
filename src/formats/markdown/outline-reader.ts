import type { DiagnosticCode } from '../codec.ts';
import type { Token } from './parser.ts';
import { readAnchor } from './references.ts';
import { SourceLines } from './source-lines.ts';
import { readTitle } from './title-text.ts';

/** An idea as found in the source. */
export interface Idea {
  /** Undefined when the source has no title for it. */
  title: string | undefined;
  /** Name by which references find it. */
  anchor?: string;
  readonly notes: { readonly lines: readonly string[]; readonly isQuote: boolean }[];
  readonly children: Idea[];
}

export interface Outline {
  readonly root: Idea;
  /** The first line of each kind of loss, counted from 1. */
  readonly warnings: Map<DiagnosticCode, number>;
}

interface Section {
  readonly idea: Idea;
  /** Heading level; 0 for the document itself. */
  readonly level: number;
}

interface ListItem {
  readonly idea: Idea;
  readonly firstLine: number;
}

const BLOCKS_WITHOUT_END = new Set(['fence', 'code_block', 'html_block']);

/**
 * Finds the ideas in a parsed Markdown file. Headings and list items become ideas, and everything
 * else becomes notes of the idea that it belongs to, as Markdown source.
 */
export class OutlineReader {
  readonly #source: SourceLines;
  readonly #root: Idea = createIdea();
  readonly #sections: Section[] = [{ idea: this.#root, level: 0 }];
  readonly #items: ListItem[] = [];
  readonly #warnings = new Map<DiagnosticCode, number>();
  #line = 0;

  constructor(source: string, frontMatter: string | undefined) {
    this.#source = new SourceLines(source);
    if (frontMatter === undefined) return;
    this.#root.notes.push({ lines: frontMatter.split('\n'), isQuote: false });
    this.#warn('kept-as-source');
  }

  read(tokens: readonly Token[]): Outline {
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index] as Token;
      this.#line = token.map?.[0] ?? this.#line;
      switch (token.type) {
        case 'bullet_list_open':
        case 'bullet_list_close':
        case 'ordered_list_close':
          break;
        case 'ordered_list_open':
          this.#warn('numbers-removed');
          break;
        case 'list_item_open': {
          const idea = createIdea();
          this.#current.children.push(idea);
          this.#items.push({ idea, firstLine: this.#line });
          break;
        }
        case 'list_item_close':
          this.#items.pop();
          break;
        case 'hr':
          this.#warn('separator-removed');
          break;
        default: {
          const end = BLOCKS_WITHOUT_END.has(token.type) ? index : endOfBlock(tokens, index);
          this.#readBlock(token, tokens[index + 1]?.content ?? '');
          index = end;
        }
      }
    }
    return { root: this.#root, warnings: this.#warnings };
  }

  /** The idea that the next block belongs to. */
  get #current(): Idea {
    return (this.#items.at(-1) ?? (this.#sections.at(-1) as Section)).idea;
  }

  #readBlock(token: Token, inlineSource: string): void {
    const isHeading = token.type === 'heading_open';
    const isText = isHeading || token.type === 'paragraph_open';
    const idea = this.#current;
    if (this.#items.length > 0) {
      const isFirst = idea.notes.length === 0 && idea.children.length === 0;
      if (isText && isFirst && idea.title === undefined) this.#setTitle(idea, inlineSource);
      else this.#addNotes(token);
    } else if (isHeading) {
      this.#openSection(Number(token.tag.slice(1)), inlineSource);
    } else {
      this.#addNotes(token);
    }
  }

  /** The first top-level heading names the document, wherever it stands. */
  #openSection(level: number, source: string): void {
    if (level === 1) {
      this.#sections.length = 1;
      if (this.#root.title === undefined) {
        this.#setTitle(this.#root, source);
        return;
      }
      this.#warn('several-titles');
    }
    while (this.#sections.length > 1 && (this.#sections.at(-1) as Section).level >= level) {
      this.#sections.pop();
    }
    const idea = createIdea();
    this.#setTitle(idea, source);
    this.#current.children.push(idea);
    this.#sections.push({ idea, level });
  }

  #addNotes(token: Token): void {
    const idea = this.#current;
    const isQuote = token.type === 'blockquote_open';
    if (!isQuote && token.type !== 'paragraph_open') this.#warn('kept-as-source');
    if (idea.children.length > 0) this.#warn('moved-to-notes');
    const [start, end] = token.map ?? [this.#line, this.#line + 1];
    const startsItem = this.#items.at(-1)?.firstLine === start;
    idea.notes.push({ lines: this.#source.block([start, end], startsItem), isQuote });
  }

  #setTitle(idea: Idea, source: string): void {
    const { title, name } = readAnchor(source);
    const { text, lost } = readTitle(title);
    idea.title = text;
    if (name !== undefined) idea.anchor = name;
    if (lost.formatting) this.#warn('formatting-removed');
    if (lost.links) this.#warn('links-as-text');
  }

  #warn(code: DiagnosticCode): void {
    if (!this.#warnings.has(code)) this.#warnings.set(code, this.#line + 1);
  }
}

function createIdea(): Idea {
  return { title: undefined, notes: [], children: [] };
}

/** Index of the token that closes the block opened at `start`. */
function endOfBlock(tokens: readonly Token[], start: number): number {
  let depth = 0;
  for (let index = start; index < tokens.length; index++) {
    depth += tokens[index]?.nesting ?? 0;
    if (depth === 0) return index;
  }
  return tokens.length - 1;
}
