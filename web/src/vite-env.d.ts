/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API. Empty in dev (Vite proxy). The only frontend config value. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
