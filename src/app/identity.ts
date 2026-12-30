const REPOSITORY = 'https://github.com/russlank/brain-tornado';

/** What exactly is running, for example "0.2.1 (57ceaf5)". The commit is missing when it is unknown. */
export const IDENTITY = __APP_COMMIT__
  ? `${__APP_VERSION__} (${__APP_COMMIT__.slice(0, 7)})`
  : __APP_VERSION__;

/** Shows the identity in a link that leads to exactly this source. */
export function showIdentity(link: HTMLAnchorElement): void {
  link.textContent = IDENTITY;
  link.href = __APP_COMMIT__
    ? `${REPOSITORY}/commit/${__APP_COMMIT__}`
    : `${REPOSITORY}/releases/tag/v${__APP_VERSION__}`;
}
