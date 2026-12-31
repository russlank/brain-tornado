import { parseInline } from './parser.ts';

/** What a title loses because titles are plain text. */
export interface TitleLosses {
  formatting: boolean;
  links: boolean;
}

/** A task list item keeps its box as text, in both directions. */
const TASK_BOX = /^\[[ xX]\] (?=\S)/;

/** The plain text of a Markdown title. Formatting is removed; the text and addresses stay. */
export function readTitle(source: string): { readonly text: string; readonly lost: TitleLosses } {
  const box = TASK_BOX.exec(source)?.[0] ?? '';
  const lost: TitleLosses = { formatting: false, links: false };
  const openLinks: { readonly address: string; readonly start: number }[] = [];
  let text = '';
  const addAddress = (address: string, shown: string) => {
    if (address === shown || address === `mailto:${shown}`) return;
    lost.links = true;
    text += ` (${address})`;
  };

  for (const token of parseInline(source.slice(box.length))) {
    switch (token.type) {
      case 'softbreak':
        text += ' ';
        break;
      case 'hardbreak':
        text += '\n';
        break;
      case 'link_open':
        openLinks.push({ address: String(token.attrGet('href') ?? ''), start: text.length });
        break;
      case 'link_close': {
        const link = openLinks.pop();
        if (link) addAddress(link.address, text.slice(link.start));
        break;
      }
      case 'image':
        text += token.content;
        addAddress(String(token.attrGet('src') ?? ''), token.content);
        break;
      default:
        // Text, code and HTML have content; the marks around formatted text do not.
        if (
          token.type !== 'text' &&
          token.type !== 'text_special' &&
          token.type !== 'html_inline'
        ) {
          lost.formatting = true;
        }
        text += token.content;
    }
  }
  return { text: box + text, lost };
}

/** Writes plain text on one line so that Markdown shows exactly this text. */
export function writeHeadingTitle(title: string): string {
  // Heading lines may end with number signs that do not belong to the text.
  return writeText(title).replace(/(?<!\\)#$/, '\\#');
}

/**
 * Like `writeHeadingTitle`, but with real line breaks. Further lines get the indentation. The anchor
 * goes behind the box of a task, which has to come first.
 */
export function writeItemTitle(title: string, indentation: string, anchor: string): string {
  const box = TASK_BOX.exec(title)?.[0] ?? '';
  const text = title.slice(box.length);
  // Breaks at the start or end of a paragraph would not count, so these are written as references.
  const [, before = '', middle = '', after = ''] = /^(\n*)([^]*?)(\n*)$/.exec(
    text,
  ) as RegExpExecArray;
  const lines = middle.split('\n').map(writeText).join(`\\\n${indentation}`);
  return box + anchor + writeText(before) + lines + writeText(after);
}

/** Escapes only what Markdown would read as markup, to keep the source pleasant to read. */
function writeText(text: string): string {
  return text
    .replace(/[\\`*[~]/g, '\\$&')
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
    .replace(/<(?=[a-z/!?])/gi, '\\<')
    .replace(/&(?=[a-z#])/gi, '\\&')
    .replace(/^[-+=#>:|]/, '\\$&')
    .replace(/^(\d{1,9})([.)])/, '$1\\$2')
    .replace(/^\s|\s$|\n/g, (space) => `&#${space.charCodeAt(0)};`);
}
