import * as React from "react";

export interface LabContext {
  active: ReadonlySet<string>;
}

/** Each typed flag on useStateLab and its id in `?lab=`. */
export const FLAG_IDS = {
  loading: "loading",
  slowLoading: "slow-loading",
  loadFailed: "load-failed",
  empty: "empty",
  notFound: "not-found",
  noPermission: "no-permission",
  sessionExpired: "session-expired",
  offline: "offline",
  reconnecting: "reconnecting",
  readOnly: "read-only",
  sectionFailed: "section-failed",
  sectionEmpty: "section-empty",
  partialData: "partial-data",
  staleData: "stale-data",
  manyItems: "many-items",
  singleItem: "single-item",
  longText: "long-text",
  saving: "saving",
  saveFailed: "save-failed",
  conflict: "conflict",
  validationError: "validation-error",
  rateLimited: "rate-limited",
  actionDenied: "action-denied",
  undoExpired: "undo-expired",
} as const;

export type GeneralFlag = keyof typeof FLAG_IDS;

export const Context = React.createContext<LabContext | null>(null);
