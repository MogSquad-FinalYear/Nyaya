import type { Classification, Role } from "./types";

/** UI-side mirror of app/security.py. Purely cosmetic: the backend is the only authority. */
const READ: Record<Role, Classification[]> = {
  judge: ["public", "restricted", "sealed"],
  registrar: ["public", "restricted", "sealed"],
  clerk: ["public", "restricted"],
  advocate: ["public", "restricted"],
  litigant: ["public", "restricted"],
  police_officer: ["public"],
  prison_officer: ["public"],
  public: ["public"],
};
const UPLOAD: Role[] = ["judge", "registrar", "clerk", "advocate", "litigant"];
const SIGN: Role[] = ["judge", "registrar", "advocate"];
const SEAL: Role[] = ["judge", "registrar"];
const SCHEDULE: Role[] = ["judge", "registrar", "clerk"];
const AUDIT: Role[] = ["judge", "registrar"];

export const can = {
  upload: (r: Role) => UPLOAD.includes(r),
  sign: (r: Role) => SIGN.includes(r),
  seal: (r: Role) => SEAL.includes(r),
  schedule: (r: Role) => SCHEDULE.includes(r),
  readAudit: (r: Role) => AUDIT.includes(r),
  readCallLog: (r: Role) => AUDIT.includes(r),
  manageResources: (r: Role) => r === "registrar",
  readClassification: (r: Role, c: Classification) => READ[r].includes(c),
  file: (r: Role) => UPLOAD.includes(r),
};

export const CONNECTOR_ROLES: Record<string, Role[]> = {
  prison: ["judge", "registrar", "clerk", "prison_officer"],
  payments: ["registrar", "clerk", "advocate", "litigant"],
  identity: ["registrar", "clerk"],
  legal_aid: ["registrar", "clerk", "advocate", "litigant"],
  bar_directory: ["registrar", "clerk"],
};

export const NEUTRAL_404 = "No such document exists, or you may not have permission to view it.";
