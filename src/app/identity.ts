const REPOSITORY = 'https://github.com/russlank/brain-tornado';

export interface Release {
  readonly version: string;
  /** Full hash, or empty when it is unknown. */
  readonly commit: string;
}

/** For example "0.3.0 (57ceaf5)". */
export function describeRelease({ version, commit }: Release): string {
  return commit ? `${version} (${commit.slice(0, 7)})` : version;
}

/** What exactly is running. */
export const IDENTITY = describeRelease({ version: __APP_VERSION__, commit: __APP_COMMIT__ });

/** Shows the identity in a link that leads to exactly this source. */
export function showIdentity(link: HTMLAnchorElement): void {
  link.textContent = IDENTITY;
  link.href = __APP_COMMIT__
    ? `${REPOSITORY}/commit/${__APP_COMMIT__}`
    : `${REPOSITORY}/releases/tag/v${__APP_VERSION__}`;
}
