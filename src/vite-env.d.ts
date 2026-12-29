/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base path the router runs under; `/` when unset. No deploy sets it today (#76). */
  readonly VITE_BASE_PATH?: string;
  /** `off` builds the pages without the stand-in MijnOverheid frame. */
  readonly VITE_FRAME?: string;
  /** The site address; set by each deploy workflow. */
  readonly VITE_SITE_URL?: string;
  /** `aan` builds the feedback form (acceptance only); anything else leaves it out. */
  readonly VITE_FEEDBACK?: string;
  /** Commit SHA and run number of the build; set by each deploy workflow. */
  readonly VITE_BUILD_SHA?: string;
  readonly VITE_BUILD_RUN?: string;
}

/** Release number from package.json, injected by vite.config.js (also for Vitest). */
declare const __APP_VERSION__: string;
