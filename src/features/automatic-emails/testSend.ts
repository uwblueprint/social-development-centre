import type { SupabaseClient } from "@supabase/supabase-js";
import { VARIABLES } from "@/features/email-editor/variables";
import { withReferLink, type FooterDoc } from "@/features/email-footer/doc";
import type { Database } from "@/lib/supabase/database.types";
import { renderDelivery, type Doc, type Fallbacks } from "./render";
import type { OutgoingEmail, Sender } from "./sender";

type Client = SupabaseClient<Database>;
type Attachment = NonNullable<OutgoingEmail["attachments"]>[number];

export const TEST_SUBJECT_PREFIX = "[Test]";
/** The preview's words for an email with no subject yet. */
const NO_SUBJECT = "(No subject yet)";
/**
 * Stands in for the person token in every link that acts on someone (unsubscribe, refer, cancel, the survey). It
 * isn't a UUID, so each of those pages and the one-click route turn it away before asking the database.
 */
export const TEST_LINK_TOKEN = "test";

/**
 * logged: outside production, an address not on EMAIL_TEST_ALLOWLIST is only logged, so the admin got nothing.
 * limit: ten tests in the last hour (automatic_email_test_allowed).
 */
export type TestSendResult = "sent" | "logged" | "limit" | "not_found" | "failed";

export type TestSendDeps = {
  /** The signed-in admin's own access. Every read and the limit go through it. */
  supabase: Client;
  sender: Sender;
  origin: string;
  /** The signed-in admin's address: the only one a test ever goes to. */
  to: string;
  emailId: string;
  /** Someone from the email's queue, as the preview shows them; null for the preview's sample member. */
  personId: string | null;
  loadFiles: (supabase: Client, emailId: string) => Promise<Attachment[]>;
  now?: () => Date;
};

const torontoDate = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Toronto" });

const examples = (group: (g: string) => boolean) =>
  Object.fromEntries(VARIABLES.filter((v) => group(v.group) && v.kind !== "link").map((v) => [v.id, v.example]));

/**
 * The saved email, filled in as the preview shows it and rendered the way the daily run renders a send (renderDelivery,
 * the saved footer and backup text, its attachments), then sent to the signed-in admin alone. Nothing is recorded:
 * no send, no occurrence, no result. The only write is the admin's count for the hourly limit.
 */
export async function sendTestEmail(deps: TestSendDeps): Promise<TestSendResult> {
  const { supabase, sender, origin, to, emailId, personId, loadFiles, now = () => new Date() } = deps;

  const saved = await supabase.from("automatic_emails").select("subject, subject_doc, body, trigger").eq("id", emailId).maybeSingle();
  if (saved.error) return failed("automatic_emails", saved.error.message);
  if (!saved.data) return "not_found";
  const email = saved.data;

  let fields: Record<string, string>;
  let canRefer: boolean;
  if (personId) {
    const person = await supabase
      .from("people")
      .select("first_name, last_name, full_name, email, memberships(joined_at)")
      .eq("id", personId)
      .maybeSingle();
    if (person.error) return failed("people", person.error.message);
    if (!person.data) return "not_found";
    const joinedAt = person.data.memberships?.joined_at;
    fields = {
      ...examples((g) => g !== "member"),
      first_name: person.data.first_name ?? "",
      last_name: person.data.last_name ?? "",
      full_name: person.data.full_name ?? "",
      email: person.data.email,
      join_date: joinedAt ? torontoDate.format(new Date(joinedAt)) : "",
    };
    canRefer = !!person.data.memberships;
  } else {
    fields = { ...examples(() => true), join_date: torontoDate.format(now()) };
    canRefer = email.trigger !== "cancelled";
  }

  const fallbackRows = await supabase.from("email_fallbacks").select("field, value");
  if (fallbackRows.error) return failed("email_fallbacks", fallbackRows.error.message);
  const fallbacks: Fallbacks = Object.fromEntries(fallbackRows.data.map((f) => [f.field, f.value]));

  const footerRow = await supabase.from("email_footer").select("doc").maybeSingle();
  if (footerRow.error) return failed("email_footer", footerRow.error.message);
  const savedFooter = footerRow.data?.doc as unknown as FooterDoc | undefined;
  const footer = savedFooter ? withReferLink(savedFooter) : undefined;

  let attachments: Attachment[];
  try {
    attachments = await loadFiles(supabase, emailId);
  } catch (error) {
    return failed("attachments", error instanceof Error ? error.message : String(error));
  }

  const rendered = renderDelivery(
    {
      send_id: "test",
      to_email: to,
      subject: email.subject,
      subject_doc: (email.subject_doc ?? {}) as Doc,
      body: (email.body ?? {}) as Doc,
      fields: { ...fields, community_survey_link: TEST_LINK_TOKEN },
      unsubscribe_token: TEST_LINK_TOKEN,
      can_refer: canRefer,
    },
    origin,
    fallbacks,
    footer,
  );
  const test: OutgoingEmail = {
    to,
    subject: `${TEST_SUBJECT_PREFIX} ${rendered.subject.replace(/\s+/g, " ").trim() || NO_SUBJECT}`,
    text: rendered.text,
    html: rendered.html,
    attachments,
  };

  const allowed = await supabase.rpc("automatic_email_test_allowed");
  if (allowed.error) return failed("automatic_email_test_allowed", allowed.error.message);
  if (!allowed.data) return "limit";

  try {
    const sent = await sender.send(test);
    if (!sent.ok) return failed("send", sent.error);
    return sent.messageId.startsWith("log:") ? "logged" : "sent";
  } catch (error) {
    return failed("send", error instanceof Error ? error.message : String(error));
  }
}

function failed(what: string, message: string): "failed" {
  console.error(`[automatic-emails] test send: ${what} failed:`, message);
  return "failed";
}
