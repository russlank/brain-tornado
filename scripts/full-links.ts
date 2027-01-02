const REPOSITORY = 'russlank/brain-tornado';

/**
 * Gives links to files of the repository their full address on GitHub, for pages that are shown
 * elsewhere. They lead to the files of the given tag, so that they fit the text for ever.
 */
export function withFullLinks(
  text: string,
  { tag, folder = '', repository = REPOSITORY }: FullLinksOptions,
): string {
  const full = (base: string) => (_match: string, start: string, path: string) =>
    `${start}${new URL(path, `${base}/${folder}`).href})`;
  return text
    .replace(
      /(!\[[^\]]*\]\()(?![a-z]+:)([^)]+)\)/g,
      full(`https://raw.githubusercontent.com/${repository}/${tag}`),
    )
    .replace(/(\]\()(?![a-z]+:|#)([^)]+)\)/g, full(`https://github.com/${repository}/blob/${tag}`));
}

export interface FullLinksOptions {
  readonly tag: string;
  /** Where the text is in the repository, for example `docs/`. By default at the top. */
  readonly folder?: string;
  /** Owner and name on GitHub. */
  readonly repository?: string;
}
