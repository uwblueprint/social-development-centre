# Email editor: backend

Two copies of the same TipTap editor:
- `src/features/email-editor/` (`EmailEditor`): the product editor. Automatic emails and the Outbox use it on real
  data.
- `src/app/design/email-editor/`: the design copy, used on demo data and at `/design/email-editor`.

Scope and decisions: the Email Editor PRD in Notion. The component holds no data of its own: a page passes data in and
saves what `onChange` gives it.

## What is stored
- `onChange` returns `{ subject, body, attachments }`. `subject` and `body` are TipTap JSON (`JSONContent`), stored as
  JSON, so personalized text stays a chip (`{ type: "personalizedText", attrs: { id } }`) and never becomes code.
- Automatic emails: `automatic_emails.subject_doc` and `body` (jsonb), plus `subject` as a plain-text copy
  ("Welcome, [First name]") for the list and search (`20261112000000_automatic_emails_editor.sql`). An Outbox edit
  keeps `body_override` as JSON and `subject_override` as plain text ([outbox.md](./outbox.md)).
- The message can contain paragraphs, one heading level, bold, italic, underline, strikethrough, highlight, links,
  bulleted and numbered lists, quotes and images (`emailImage`: `src`, `alt`, `width`).
- **Nothing checks the document's shape on save.** `save_automatic_email` stores whatever JSON it gets. The renderer
  (`src/features/automatic-emails/render.ts`) only draws the nodes above and drops anything else, and escapes every
  value. A server-side shape check and size limits are still to do (see [Limits](#limits)).
- **Autosave:** the page debounces about a second after the last change, saves, then passes `saveState`. Saving a draft
  never publishes or approves anything. In the Outbox, edits apply only on **Save edits**.

## Personalized text and backup text
- Ids, labels and default backup text are in `variables.ts`: `first_name` → "there", `full_name` → "friend", referrer
  and referred names → "a friend", last names → nothing. `email` and `join_date` always exist.
  `community_survey_link` is a link chip ([community-survey.md](./community-survey.md)).
- `email_fallbacks` holds one saved backup text per field, shared by every email; `set_email_fallback(field, value)`
  saves it. A field with no row uses the default. The send reads the current value, so a change applies to every email
  not yet sent. Sent emails don't store their rendered text, so there is no record of the backup text a sent email used.
- Which fields each trigger has: `variables.ts`, mirrored by `email_field_available` in the database. Publishing is
  blocked if an email uses a field its trigger can't fill, and if the message is empty (`publish_automatic_email`).
- Rendering fills each chip with the member's value, or the backup text when empty, and escapes it. `email_deliveries()` formats `join_date` as
  "March 4, 2026" (Toronto time).

## Files
Not built. On real data the editor runs with `files={false}`: no Image or Attach buttons, and dropped files are
ignored. What it needs ([backend-needed.md](../launch/backend-needed.md#5-automatic-emails-adminautomatic-emails)):
- `uploadImage(file) → Promise<url>`: PNG, JPG, GIF or WebP, up to 5 MB. The URL must stay reachable from inboxes after
  sending (public, long-lived). The editor stores the URL and a display `width` (up to 600).
- `uploadAttachment(file, onProgress) → Promise<void>`: PDF, PNG/JPG/GIF/WebP, TXT, DOCX or CSV. Reject a type whose
  content doesn't match its extension. Attachments go out as email attachments, not links. Removing one from a draft
  should delete its upload.
- `attachments` is a list of `AttachmentItem` (`id`, `name`, `size`, `kind`, `status`, `progress`, optional
  `previewUrl`). Save only items with `status: "done"`; pass saved ones back as `initialAttachments`.

## Limits
The editor enforces these; the server doesn't yet.

| | Limit |
|---|---|
| Subject | 150 characters (required) |
| Message | Required; warn past 10,000 characters |
| Link | http(s) only, up to 2,048 characters; link text up to 100 |
| Images | 5 MB each; PNG, JPG, GIF or WebP |
| Attachments | 10 MB each, 20 MB and 10 files per email |

## Sending
- `render.ts` turns the JSON into email-safe HTML and a plain-text alternative: one column, links as plain `<a>`,
  images with `width` set, inline styles only (email clients can't read CSS variables).
- Highlights go out as inline `<span style="background-color:#fef08a">`, not `<mark>` (Outlook desktop doesn't style
  it reliably).
- The footer from Settings is added when the email goes out, with the unsubscribe link, the refer link for current
  members, and the one-click `List-Unsubscribe` and `List-Unsubscribe-Post` headers ([settings.md](./settings.md),
  [unsubscribe.md](./unsubscribe.md)).
- Test images, headings and quotes in Gmail, Outlook and Apple Mail, light and dark: dark modes may invert colours.
- Every link counts as a call to action, named by its link text (PRD). No click tracking is built.

## Test email
Not built ([backend-needed.md](../launch/backend-needed.md#5-automatic-emails-adminautomatic-emails)). It needs the signed-in admin's address, a subject
prefixed `[TEST]`, and a real or sample member for the personalized text. It shouldn't count toward any member limit.
