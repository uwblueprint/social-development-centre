"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import { EMAIL_FOOTER } from "./EmailEditor";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogActions,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { VARIABLES } from "@/app/design/email-editor/variables";
import { type AutomaticEmail, MEMBERS, upcomingRecipients, TODAY, textToDoc } from "../_data";
import { REPLY_TO } from "@/features/automatic-emails/footer";
import type { Recipient } from "@/features/automatic-emails/model";
import { renderEmailDoc, renderEmailText } from "./renderEmail";

const SAMPLE = "Maya Chen";
const SAMPLE_ADDRESS = "maya@example.com";

/** The previewed member's details by variable id. Referrer and referred names use the editor's examples. */
function valuesFor(name: string): Record<string, string> {
  const m = MEMBERS.find((x) => x.n === name) ?? { n: name, d: 0 };
  const [first, ...rest] = m.n.split(" ");
  const joined = new Date(TODAY);
  joined.setDate(joined.getDate() - m.d);
  const examples = Object.fromEntries(VARIABLES.filter((v) => v.group !== "member").map((v) => [v.id, v.example]));
  return {
    ...examples,
    first_name: first,
    last_name: rest.join(" "),
    full_name: m.n,
    email: m.n === SAMPLE ? SAMPLE_ADDRESS : `${m.n.toLowerCase().split(" ").join(".")}@example.org`,
    join_date: joined.toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" }),
  };
}

const Mail = styled.div`
  margin-top: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  overflow: hidden;
`;

const MailHeaders = styled.dl`
  margin: 0;
  padding: var(--space-3) var(--space-4);
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--space-1) var(--space-3);
  font-size: var(--text-sm);
  border-bottom: 1px solid var(--color-border);

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
`;

const MailBody = styled.div`
  padding: var(--space-5) var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  font-size: var(--text-md);
  line-height: var(--leading-prose);

  p,
  h1 {
    margin: 0;
  }
  /* Heading and quote as the editor shows them (src/features/email-editor/components/MessageField.tsx). */
  h1 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    line-height: var(--leading-heading);
  }
  blockquote {
    margin: 0;
    padding-left: var(--space-3);
    border-left: 2px solid var(--color-border-strong);
    color: var(--color-text-muted);
  }
  img {
    display: block;
    max-width: 100%;
    height: auto;
  }
  /* The survey link: made per person when it sends, so here it is link-styled words that go nowhere. */
  [data-link] {
    color: var(--color-mention);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
`;

const BodyPlaceholder = styled.div`
  padding: var(--space-4);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-sm);
  font-size: var(--text-sm);
  line-height: var(--leading-footer);
  color: var(--color-text-muted);
`;

const MailFooter = styled.div`
  padding: var(--space-3) var(--space-4);
  border-top: 1px solid var(--color-border);
  font-size: var(--text-xs);
  line-height: var(--leading-footer);
  color: var(--color-text-muted);

  p {
    margin: 0;
  }
`;

const Underlined = styled.span`
  text-decoration: underline;
`;

const Strong = styled.span`
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
`;

export function EmailPreviewDialog({
  open,
  onOpenChange,
  email,
  fallbacks,
  real,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: AutomaticEmail;
  fallbacks: Record<string, string>;
  /** Real data: the people the Outbox has queued (empty shows the sample member), the saved footer and reply-to, and the test send. */
  real?: { recipients: Recipient[]; footer: ReactNode; replyTo: string | null; sendTest: (personId: string | null) => Promise<boolean> };
}) {
  const { toast } = useToast();
  // Who it can be previewed as, by a stable value: the demo member's name, or the person's id.
  const people = useMemo(() => {
    if (!real) return upcomingRecipients(email).map((m) => ({ value: m.name, name: m.name, email: `${m.name.toLowerCase().split(" ").join(".")}@example.org`, fields: null }));
    const seen = new Set<string>();
    return real.recipients.flatMap((r) => (seen.has(r.personId) ? [] : (seen.add(r.personId), [{ value: r.personId, name: r.name, email: r.email, fields: r.fields }])));
  }, [email, real]);
  const [picked, setPicked] = useState("");
  const [sending, setSending] = useState(false);
  const sample = people.length === 0;
  const member = people.find((p) => p.value === picked) ?? people[0];
  const asMember = member?.name ?? SAMPLE;
  const first = member?.fields?.first_name ?? asMember.split(" ")[0];
  const address = member?.email ?? SAMPLE_ADDRESS;
  const options = people.map((p) => ({ value: p.value, label: p.name }));
  // A real person's own details; what they don't have stays blank so the backup text shows, as it will when sent.
  const values = member?.fields ? { ...valuesFor(SAMPLE), first_name: "", last_name: "", full_name: "", join_date: "", ...member.fields } : valuesFor(asMember);
  const subjectDoc = email.subjectDoc ?? (email.subject ? textToDoc(email.subject) : undefined);
  const subject = renderEmailText(subjectDoc, values, fallbacks) || "(No subject yet)";
  const sendTest = async () => {
    if (!real) {
      toast({ title: `Test sent to your inbox, previewed as ${asMember}` });
      return;
    }
    if (sending) return;
    setSending(true);
    try {
      if (await real.sendTest(sample ? null : (member?.value ?? null))) toast({ title: `Test sent to your inbox, previewed as ${asMember}` });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Preview email</DialogTitle>
        <DialogDescription style={{ lineHeight: "var(--leading-prose)" }}>
          {sample
            ? "Shown with a sample member. Fields with no value use their backup text."
            : `Shown with ${first}'s details. Fields with no value use their backup text.`}
        </DialogDescription>
        {!sample && (
          <Field label="Preview as">
            {(props) => <Select {...props} options={options} value={member?.value ?? ""} onValueChange={setPicked} />}
          </Field>
        )}
        <Mail>
          <MailHeaders>
            <dt>From</dt>
            <dd>Social Development Centre</dd>
            <dt>To</dt>
            <dd>
              {asMember} &lt;{address}&gt;
            </dd>
            {(!real || real.replyTo !== null) && (
              <>
                <dt>Reply-to</dt>
                <dd>{real?.replyTo ?? REPLY_TO}</dd>
              </>
            )}
            <dt>Subject</dt>
            <dd>
              <Strong>{subject}</Strong>
            </dd>
          </MailHeaders>
          <MailBody>
            {email.body ? renderEmailDoc(email.body, values, fallbacks) : <BodyPlaceholder>No message yet.</BodyPlaceholder>}
          </MailBody>
          <MailFooter>
            {real ? (
              real.footer
            ) : (
              <>
                <p>{EMAIL_FOOTER.organization}</p>
                <p>{`${EMAIL_FOOTER.address} · ${EMAIL_FOOTER.contact}`}</p>
                <p>
                  {EMAIL_FOOTER.reason} <Underlined>Unsubscribe from emails</Underlined> · <Underlined>{EMAIL_FOOTER.referLink}</Underlined> ·{" "}
                  <Underlined>Cancel membership</Underlined>
                </p>
              </>
            )}
          </MailFooter>
        </Mail>
        <DialogActions>
          <Button $variant="outline" onClick={() => void sendTest()} aria-disabled={sending || undefined} aria-busy={sending || undefined}>
            <Icon icon={Send} size={14} />
            Send test to my inbox
          </Button>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

