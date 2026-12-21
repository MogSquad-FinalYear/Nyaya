# NYAYA

NYAYA is a React/Vite frontend for an Indian Family Court Management System.
It presents court operations, filing, documents, hearings, legal research,
video evidence review, and optional image screening through independent
backends.

The Court Backend is authoritative for authentication, roles, jurisdictions,
effective permissions, case records, case types, resource access, and filing
rules. The frontend never grants access solely from a role name.

## Scope

Family Court case types are returned by the Court Backend. They include:

- Divorce Petition
- Mutual Consent Divorce
- Judicial Separation
- Restitution of Conjugal Rights
- Annulment / Nullity of Marriage
- Maintenance Petition
- Child Custody Petition
- Child Visitation and Access Rights
- Guardianship Petition
- Marital Property Dispute
- Marital Relationship Injunction
- Legitimacy Declaration

Legal requirements and personal-law distinctions are not hardcoded in the
frontend. Court-specific fee and scrutiny behavior come from the Court
Backend.

## Services

| Service | Environment variable | Responsibility |
|---|---|---|
| Court Backend | `VITE_COURT_URL` | Authentication, Family Court cases, filing, documents, scheduling |
| Legal RAG | `VITE_LEGALRAG_URL` | Legal research decision support |
| VideoRAG | `VITE_VIDEORAG_URL` | Video evidence analysis |
| CernPix | `VITE_CERNPIX_URL` | Optional image-screening indicators |

Each integration remains independent. No confidential court record is
automatically uploaded to Legal RAG or VideoRAG.

## Authentication and authorization

- Court login uses `POST /api/auth/login`.
- Short-lived RS256 bearer access tokens are held in memory.
- Refresh tokens remain in the HttpOnly `veritas_refresh` cookie.
- Logout uses `POST /api/auth/logout`.
- Session restoration uses `POST /api/auth/refresh` and `GET /api/auth/me`.
- The frontend never sends legacy `X-User-Id`, `X-Role`, or
  `X-Jurisdiction` headers.
- Navigation and protected routes use permissions returned by `/api/auth/me`.
- Multi-role and multi-jurisdiction accounts expose an explicit in-memory
  active role and jurisdiction context. Selecting a context does not grant or
  change backend permissions.
- Restricted resource responses may be returned as neutral 404s by the
  backend and are handled without revealing resource existence.

## Routes

- `/cases` and `/cases/:caseId`
- `/filing`
- `/documents` and `/documents/:documentId`
- `/schedule` and `/hearings`
- `/law`
- `/video`
- `/login`

`/dashboard` and `/index.html` redirect to `/cases`. The Court Backend performs
the final authorization for every protected resource and operation.

## Development

Requirements:

- Node.js 18 or newer

```bash
npm install
npm run dev -- --host
npm test
npm run lint
npm run build
npm run preview -- --host
```

Configure service URLs through Vite environment variables:

```bash
VITE_COURT_URL=http://localhost:8020
VITE_LEGALRAG_URL=http://localhost:8000
VITE_VIDEORAG_URL=http://localhost:8001
VITE_CERNPIX_URL=http://localhost:8010
```

Do not place refresh tokens or confidential party data in browser storage.
Filing drafts are kept in memory only and are not persisted to localStorage or
sessionStorage.

## Implemented frontend areas

- Family Court case board and case details
- Backend-configured case-type filing workflow
- Court fee calculation and filing scrutiny
- Document registry, versions, extraction, integrity, audit, signature, and seal
  controls
- Hearing availability, conflict display, scheduling, adjournment, and cause
  lists
- Independent Legal RAG and VideoRAG pages
- Optional CernPix screening indicators embedded in image documents

## Known limitations

- Court fees in the backend may be placeholder rates, not statutory fees.
- Digital signatures and seals in the backend are HMAC-based tamper evidence,
  not legally verifiable PKI signatures.
- Scheduling reminders are queued only; no delivery transport is guaranteed.
- The prison role is disabled in the backend by default.
- Police task interfaces are not added here until their request and response
  schemas are available and verified.
- Legal RAG and VideoRAG outputs remain decision support and auxiliary evidence
  tools, never judicial findings.
- CernPix output is a technical screening indicator and does not establish
  image authenticity or admissibility.
