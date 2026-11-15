/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CERNPIX_URL: string;
  readonly VITE_LEGALRAG_URL: string;
  readonly VITE_VIDEORAG_URL: string;
  readonly VITE_COURT_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
