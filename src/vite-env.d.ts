/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CERNPIX_URL: string;
  readonly VITE_LEGALRAG_URL: string;
  readonly VITE_VIDEORAG_URL: string;
  readonly VITE_COURT_URL: string;
  /** Trial: "true" sends Legal RAG files from the Documents page straight to the Legal RAG backend. */
  readonly VITE_RAG_DIRECT_UPLOAD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
