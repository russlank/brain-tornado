import { describeRelease, IDENTITY, type Release } from './identity.ts';

const HOUR = 3_600_000;

/**
 * - `current`: this is the newest version of the server.
 * - `ready`: a newer one starts when the page is loaded again.
 * - `unknown`: the server did not answer, or the newer version is not completely available yet.
 */
export type UpdateState = 'current' | 'ready' | 'unknown';

/**
 * Keeps the application on the device, for starting without a connection, and finds out about newer
 * versions. It never loads the page again: only the user knows when that is convenient.
 */
export class Updates {
  readonly #onReady: (version: string) => void;
  /** Undefined where browsers have no service workers, for example on pages without HTTPS. */
  readonly #registration: Promise<ServiceWorkerRegistration | undefined>;
  #lastCheck = 0;

  constructor(onReady: (version: string) => void) {
    this.#onReady = onReady;
    this.#registration = register();
    void this.check();
    setInterval(() => void this.check(), HOUR);
    // Timers stand still while a computer sleeps.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - this.#lastCheck > HOUR) void this.check();
    });
  }

  async check(): Promise<UpdateState> {
    this.#lastCheck = Date.now();
    try {
      // The address with a question mark is not among the files that are kept on the device.
      const newest = await readVersion('./version.json?newest');
      if (newest === IDENTITY) return 'current';
      if (!(await this.#prepare(newest))) return 'unknown';
      this.#onReady(newest);
      return 'ready';
    } catch {
      return 'unknown';
    }
  }

  /** Has the browser store the newer version. Returns whether the next start will use it. */
  async #prepare(newest: string): Promise<boolean> {
    const registration = await this.#registration;
    // Without files on the device, the next start asks the server anyway.
    if (!registration?.active) return true;
    await registration.update();
    await settled(registration.installing ?? registration.waiting);
    return (await readVersion('./version.json')) === newest;
  }
}

async function register(): Promise<ServiceWorkerRegistration | undefined> {
  // The development server changes its files all the time.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return undefined;
  try {
    return await navigator.serviceWorker.register('./service-worker.js', {
      updateViaCache: 'none',
    });
  } catch {
    // The application works without it, but not without a connection.
    return undefined;
  }
}

async function readVersion(address: string): Promise<string> {
  const response = await fetch(address, { cache: 'no-store' });
  return describeRelease((await response.json()) as Release);
}

/** Waits until a new version is in use or was given up. */
function settled(worker: ServiceWorker | null): Promise<void> {
  return new Promise((resolve) => {
    const isSettled = () => !worker || ['activated', 'redundant'].includes(worker.state);
    if (isSettled()) return resolve();
    worker?.addEventListener('statechange', () => {
      if (isSettled()) resolve();
    });
  });
}
