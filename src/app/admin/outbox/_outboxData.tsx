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
  /** Whether Resend exists. Off for real data: there is no resend backend yet (docs/backend/launch-gaps/outbox.md). */
  canResend: boolean;
}

export const SEED_DATA: OutboxData = { members: MEMBERS, templates: TEMPLATES, canResend: true };

const OutboxDataContext = React.createContext<OutboxData>(SEED_DATA);

export const OutboxDataProvider = OutboxDataContext.Provider;
export const useOutboxData = () => React.useContext(OutboxDataContext);
