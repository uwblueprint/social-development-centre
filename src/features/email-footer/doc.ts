/*
 * The footer at the end of every email SDC sends, as a small rich-text document (TipTap JSON, the same shape
 * the email editor stores). Admins edit it in Settings; the sender renders it under each email when it goes
 * out, so anything not sent yet gets the latest footer. Backend: docs/backend/settings.md.
 *
 * Three links are fixed parts of it, as `footerLink` nodes: the unsubscribe link (the law requires a way out in
 * every email), the cancel-membership link and the refer link (SDC, 27 Nov: "invite a friend" sits next to them).
 * They can be moved by typing around them, never removed or doubled. Only the refer link's words can change: they
 * live in `email_settings.refer_link_text` (supabase/migrations/20261127000000_refer_link_text.sql), and the footer
 * carries them on the node as `attrs.text` while it's on screen (getEmailFooter adds them; saveEmailFooter saves them).
 */

import { DEMO_DATA } from "@/lib/demoData";

/** TipTap JSON, typed loosely: it comes from the database. */
export type FooterDoc = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: FooterDoc[];
};

export const FOOTER_LINKS = {
  unsubscribe: "Unsubscribe from emails",
  cancel: "Cancel membership",
  refer: "Refer a friend",
} as const;

export type FooterLinkKind = keyof typeof FOOTER_LINKS;

/**
 * The refer link's words. These rules match `set_refer_link_text` and the `email_settings` table's check, so the
 * editor catches what the database would refuse.
 */
export const REFER_LINK = {
  /** The database's default ('Refer a friend'), used until an admin changes it or when it can't be read. */
  defaultText: FOOTER_LINKS.refer as string,
  /** What the demo shows: SDC's own words for it in the 27 Nov meeting. */
  demoText: "Invite a friend",
  maxLength: 40,
};

/** Line breaks, tabs and runs of spaces become one space; then trimmed. What the database stores. */
export function normalizeReferLinkText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

// Control and invisible formatting characters (soft hyphen, zero-width, bidi overrides, BOM), and < >.
const UNSAFE = /[<>\p{Cc}\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/u;
// Text that reads as an address: spam filters flag a link whose text doesn't match where it goes.
const LOOKS_LIKE_ADDRESS = /@|:\/\/|www\./i;

/** The error to show for refer link text, or undefined if it can be saved. Expects normalized text. */
export function referLinkTextError(text: string): string | undefined {
  if (!text) return "Enter the link text. The link stays in every email, so it needs words.";
  // Counted in characters as the database counts them, so an emoji is one.
  if ([...text].length > REFER_LINK.maxLength) return `Use ${REFER_LINK.maxLength} characters or fewer.`;
  if (LOOKS_LIKE_ADDRESS.test(text)) return "Use words, not a web or email address.";
  if (UNSAFE.test(text)) return "Remove the < or > or any hidden characters.";
  return undefined;
}

/** Saved text, or the default if it's missing or something the footer can't show. Never blank. */
export function referLinkTextOrDefault(value: unknown) {
  const text = normalizeReferLinkText(typeof value === "string" ? value : "");
  return text && !referLinkTextError(text) ? text : REFER_LINK.defaultText;
}

/** The words a fixed link shows: the refer link's own, the others' fixed ones. */
export function linkLabel(node: FooterDoc): string {
  const kind = node.attrs?.kind as FooterLinkKind;
  if (kind === "refer") return referLinkTextOrDefault(node.attrs?.text);
  return FOOTER_LINKS[kind] ?? "";
}

/** Most footers are a few lines; this stops a pasted document, not a long address. */
export const FOOTER_MAX_CHARS = 1000;

const text = (t: string): FooterDoc => ({ type: "text", text: t });
const link = (kind: FooterLinkKind): FooterDoc => ({ type: "footerLink", attrs: { kind } });
const referLink = (words: string): FooterDoc => ({ type: "footerLink", attrs: { kind: "refer", text: words } });

/**
 * The footer before anyone edits it: the one Automatic emails shows today. The refer link carries the demo's words
 * on demo data; on real data getEmailFooter replaces them with the saved ones.
 */
export function defaultFooterDoc(): FooterDoc {
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: [text("Social Development Centre Waterloo Region")] },
      { type: "paragraph", content: [text("Mailing address to come · suhanya@waterlooregion.org")] },
      {
        type: "paragraph",
        content: [
          text("You're getting this because you're an SDC member. "),
          link("unsubscribe"),
          text(" · "),
          link("cancel"),
          text(" · "),
          referLink(DEMO_DATA ? REFER_LINK.demoText : REFER_LINK.defaultText),
        ],
      },
    ],
  };
}

/** The refer link node's words as they are (not checked), or undefined when the footer has no refer link. */
function rawReferText(doc: FooterDoc): unknown {
  let found: unknown;
  const walk = (n: FooterDoc) => {
    if (n.type === "footerLink" && n.attrs?.kind === "refer") found = n.attrs?.text;
    n.content?.forEach(walk);
  };
  walk(doc);
  return found;
}

/** The refer link's words in a footer, as the database would store them. Blank when it has none. */
export function referTextOf(doc: FooterDoc): string {
  const raw = rawReferText(doc);
  return normalizeReferLinkText(typeof raw === "string" ? raw : "");
}

/**
 * The footer with its refer link, showing these words. A footer saved before the refer link existed has none: it's
 * added after the last fixed link (" · Refer a friend"), so every footer has it, as the editor and the sender expect.
 */
export function withReferLink(doc: FooterDoc, words: string): FooterDoc {
  const copy = JSON.parse(JSON.stringify(doc)) as FooterDoc;
  let has = false;
  const walk = (n: FooterDoc) => {
    if (n.type === "footerLink" && n.attrs?.kind === "refer") {
      n.attrs = { ...n.attrs, text: words };
      has = true;
    }
    n.content?.forEach(walk);
  };
  walk(copy);
  if (has) return copy;
  const paragraphs = copy.content ?? (copy.content = []);
  const isFixed = (n: FooterDoc) => n.type === "footerLink";
  const at = paragraphs.findLastIndex((p) => (p.content ?? []).some(isFixed));
  if (at < 0) {
    paragraphs.push({ type: "paragraph", content: [referLink(words)] });
    return copy;
  }
  const line = [...(paragraphs[at].content ?? [])];
  line.splice(line.findLastIndex(isFixed) + 1, 0, text(" · "), referLink(words));
  paragraphs[at] = { ...paragraphs[at], content: line };
  return copy;
}

/** The footer as set_email_footer stores it: the refer link's words live in email_settings, not in the footer. */
export function withoutReferText(doc: FooterDoc): FooterDoc {
  const strip = (n: FooterDoc): FooterDoc => {
    const out: FooterDoc = { ...n };
    if (n.type === "footerLink" && n.attrs?.kind === "refer") out.attrs = { kind: "refer" };
    if (n.content) out.content = n.content.map(strip);
    return out;
  };
  return strip(doc);
}

/** How many of each fixed link a document has. */
export function countLinks(doc: FooterDoc): Record<FooterLinkKind, number> {
  const counts: Record<FooterLinkKind, number> = { unsubscribe: 0, cancel: 0, refer: 0 };
  const walk = (n: FooterDoc) => {
    const kind = n.type === "footerLink" ? (n.attrs?.kind as FooterLinkKind) : null;
    if (kind && kind in counts) counts[kind] += 1;
    n.content?.forEach(walk);
  };
  walk(doc);
  return counts;
}

/** The footer's words, without the fixed links. */
export function footerWords(doc: FooterDoc): string {
  const out: string[] = [];
  const walk = (n: FooterDoc) => {
    if (n.type === "text" && n.text) out.push(n.text);
    n.content?.forEach(walk);
  };
  walk(doc);
  return out.join("").replace(/[·\s]+/g, " ").trim();
}

/** Null when the footer can be saved, or why not. The same check runs in the editor and on the server. */
export function footerProblem(doc: FooterDoc): string | null {
  if (doc?.type !== "doc" || !Array.isArray(doc.content)) return "The footer couldn’t be read. Reload the page and try again.";
  const counts = countLinks(doc);
  if (counts.unsubscribe !== 1 || counts.cancel !== 1 || counts.refer !== 1) return "The footer needs its unsubscribe, cancel and refer links. Reload the page to get them back.";
  if (!footerWords(doc)) return "Write the footer members see at the end of every email.";
  if (footerWords(doc).length > FOOTER_MAX_CHARS) return `Keep the footer under ${FOOTER_MAX_CHARS} characters.`;
  const referError = referLinkTextError(referTextOf(doc));
  if (referError) return `Refer link: ${referError}`;
  return null;
}

/** Where each fixed link goes for one email. A link with no address yet is left out of the email. */
export type FooterUrls = Partial<Record<FooterLinkKind, string>>;

/** Literal colours: email clients can't read the kit's CSS variables (render.ts does the same). */
const MUTED = "#6b6b6b";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * The fixed links that go out today, each with the page it opens. Cancel membership has no page yet, so the
 * sender leaves it out (and so do the previews, so they show what members get). The refer link goes to current
 * members; an email to someone whose membership ended leaves it out (render.ts).
 */
export const SENT_LINKS: FooterLinkKind[] = ["unsubscribe", "refer"];

/**
 * A paragraph's inline nodes, with any link that has no address dropped along with one " · " next to it: the one
 * before it, or the one after it when there's none before (a link first on its line). No double spaces are left.
 */
export function inline(nodes: FooterDoc[] = [], urls: FooterUrls): FooterDoc[] {
  const out: FooterDoc[] = [];
  let afterDrop = false;
  let stripNextSeparator = false;
  for (const n of nodes) {
    if (n.type === "footerLink" && !urls[n.attrs?.kind as FooterLinkKind]) {
      const prev = out.at(-1);
      if (prev?.type === "text" && prev.text && /·\s*$/.test(prev.text)) {
        const rest = prev.text.replace(/\s*·\s*$/, "");
        if (rest) out[out.length - 1] = { ...prev, text: rest };
        else out.pop();
      } else {
        stripNextSeparator = true;
      }
      afterDrop = true;
      continue;
    }
    if (afterDrop && n.type === "text" && n.text) {
      let rest = stripNextSeparator ? n.text.replace(/^\s*·\s*/, "") : n.text;
      const prev = out.at(-1);
      // One space where the link was, never two.
      if (prev?.type === "text" && /\s$/.test(prev.text ?? "")) rest = rest.replace(/^\s+/, "");
      else if (stripNextSeparator && prev && rest && !/^\s/.test(rest)) rest = ` ${rest}`;
      afterDrop = stripNextSeparator = false;
      if (rest) out.push({ ...n, text: rest });
      continue;
    }
    afterDrop = stripNextSeparator = false;
    out.push(n);
  }
  return out;
}

/** The footer as email HTML: small, muted lines; bold, italic and underline kept; the fixed links as links. */
export function footerHtml(doc: FooterDoc, urls: FooterUrls): string {
  const paragraphs = (doc.content ?? []).map((p) => {
    const body = inline(p.content, urls)
      .map((n) => {
        if (n.type === "hardBreak") return "<br>";
        if (n.type === "footerLink") {
          const kind = n.attrs?.kind as FooterLinkKind;
          return `<a href="${escape(urls[kind] ?? "")}" style="color:${MUTED}">${escape(linkLabel(n))}</a>`;
        }
        let out = escape(n.text ?? "");
        for (const m of n.marks ?? []) {
          if (m.type === "bold") out = `<strong>${out}</strong>`;
          else if (m.type === "italic") out = `<em>${out}</em>`;
          else if (m.type === "underline") out = `<u>${out}</u>`;
        }
        return out;
      })
      .join("");
    return `<p style="margin:0">${body || "&nbsp;"}</p>`;
  });
  return `<div style="font-size:12px;line-height:1.5;color:${MUTED}">${paragraphs.join("")}</div>`;
}

/** The footer as plain text, each fixed link written out with its address. */
export function footerText(doc: FooterDoc, urls: FooterUrls): string {
  return (doc.content ?? [])
    .map((p) =>
      inline(p.content, urls)
        .map((n) => {
          if (n.type === "hardBreak") return "\n";
          if (n.type === "footerLink") {
            const kind = n.attrs?.kind as FooterLinkKind;
            return `${linkLabel(n)}: ${urls[kind]}`;
          }
          return n.text ?? "";
        })
        .join("")
        .trimEnd(),
    )
    .join("\n");
}
