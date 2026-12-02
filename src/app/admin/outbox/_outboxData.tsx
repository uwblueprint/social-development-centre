"use client";

import * as React from "react";
import type { FooterDoc } from "@/features/email-footer/doc";
import { MEMBERS, TEMPLATES, type Member, type Template, type TemplateKey } from "./_data";

/**
 * The members and automatic emails the screen shows. OutboxPage provides them (the demo seed, with the State lab's
 * Long text swapping in longer ones, or what the server loaded); components read them with `useOutboxData()`.
 */
export interface OutboxData {
  members: Member[];
  templates: Record<TemplateKey, Template>;
  /** Real data: the footer saved in Settings. Absent in the demo, which shows its own sample footer. */
  footer?: FooterDoc;
  /**
   * Whether Resend exists. Off everywhere, the demo included: the backend never resends a bounced send. A bounce
   * stops all email to that address until it changes (docs/launch/backend-needed.md, section 16, item 7).
   */
  canResend: boolean;
}

export const SEED_DATA: OutboxData = { members: MEMBERS, templates: TEMPLATES, canResend: false };

const OutboxDataContext = React.createContext<OutboxData>(SEED_DATA);

export const OutboxDataProvider = OutboxDataContext.Provider;
export const useOutboxData = () => React.useContext(OutboxDataContext);
