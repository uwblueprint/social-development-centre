# Outbox: launch gaps

Screen: `/admin/outbox` (`src/app/admin/outbox/`). With `NEXT_PUBLIC_DEMO_DATA=1` it runs on the demo seed and the State lab, as before. Otherwise `page.tsx` calls `requireAdmin()` and `loadOutbox()` (`src/features/outbox/queries.ts`), and the screen saves through `/api/outbox/commit`.

## Wired

**Reading** (`loadOutbox`). Each part loads on its own (`Promise.allSettled`), so one failing part never blanks the page:

| What | Source | If it fails |
|---|---|---|
| For review, scheduled, past due | RPC `outbox_upcoming(30)`, paged 1,000 rows at a time with `.range()` | The list and calendar show "Couldn't load the Outbox" with Try again (`router.refresh()`) |
| Couldn't send (failed or bounced) | RPC `outbox_not_sent(30)`, paged | Same as above |
| Automatic emails (name, subject, body, rule) | table `automatic_emails`, paged | Same as above |
| Tag names (for rules) | table `tags`, paged | Same as above |
| Sent today (calendar "N sent", the member panel's other emails) | `email_sends` where `status = 'sent'`, sent today, with `people(...)` embedded, paged | Only the calendar shows "Couldn't load", with Try again; the list still works |
| Whether today's run has happened | `email_runs` (today, finished) | Falls back to "after 11 am" |
| Footer | `getEmailFooter()` (`email_footer`) | Falls back to `defaultFooterDoc()` |
| Join dates ("Member since") | `memberships.joined_at`, `.in()` in chunks of 200 | "Member since" is left out |
| Trigger dates ("Joined Oct 8 · Sends Oct 9") | `email_occurrences.event_at`, chunks of 200 | Only "Sends Oct 9" shows |

A person's names, email and tags come from the RPC rows themselves, so `people` and `member_tags` are no longer read by id. An Outbox edit is read from the RPC rows: subject edited when `subject` differs from the automatic email's subject, and message edited when `body` differs from its body; `outbox_upcoming`'s `edited = false` rules out both. (`subject_doc` alone can't tell: it is `{}` by default on `automatic_emails` too, which made every send look edited.)

**Saving** goes through `POST /api/outbox/commit` (`src/app/api/outbox/commit/route.ts`; a body that isn't a list of well-formed changes gets a 400). Each change is held in the browser for its 9-second Undo, then sent (`useHeldChanges`, `src/features/outbox/commit.ts`). Leaving for another admin page sends what's held at once with an ordinary request; if that fails, the same failure toast (with Try again) shows on the page the admin went to. Closing the tab sends it with `keepalive`, split into bodies under 60 KB (browsers drop keepalive bodies over 64 KB without telling anyone).

| Action | RPC |
|---|---|
| Approve, one or many | `approve_sends(p_items)` |
| Delete email, one or many | `remove_sends(p_items)` |
| Save edits | `edit_send(occurrence, person, subject as plain text, body as JSON)` |
| Reset to original template | `edit_send(…, null, null)` |

Fixes compared with the old wiring (#92):
- A failed save now rolls the screen back and shows "Couldn't approve the email" (or delete, or "Couldn't save your edits") with Try again. Before, the screen kept showing the change.
- A refresh (Try again, or after "already changed") keeps changes that are still held or in flight, so they don't flicker back.
- No unbounded `.in()` lists; every read that can pass 1,000 rows is paged.
- If the footer read fails, the default footer shows instead of throwing.
- Links to an automatic email go to `/admin/automatic-emails?email=<id>`.
- The open tab is in the address: `?tab=all` or `?tab=couldnt-send` (For review is the default and isn't in the address). It's rewritten in place with `history.replaceState`, so switching tabs doesn't refetch the page.

## Needs backend

Each of these is hidden when demo data is off, and still works on demo data.

- **Resend** (for a bounced send). Off everywhere, demo included, because the backend never resends a bounce (see the top of `notifications.md`). Hidden in the email view, in the selection bar (a bounced selection offers Delete only) and for the A shortcut (`canResend: false` in `OutboxPage.tsx`, `_outboxData.tsx` and `_longText.ts`). If product wants it later: `resend_send(p_occurrence_id uuid, p_person_id uuid) returns void`. It should move a `not_sent` / `bounced` send back to `pending`, due at the next daily run, and raise `55000` if it already left the Couldn't send tab. Add `{ kind: "resend", items }` to `OutboxChange` and the commit route. The UI is ready: `resend()` in `src/app/admin/outbox/_components/OutboxPage.tsx`. Bounces can't be detected with Gmail SMTP anyway (docs/backend/automatic-emails.md), so no send is ever `bounced` today.
- **"Not approved in time" as a Couldn't send reason** (`fail: "admin"`). Not shown: the backend keeps a past-due send waiting for review (status `past_due`, no expiry), so it shows in For review as "N days late". The design's Couldn't send card for it never appears. No change needed unless product wants past-due sends to expire.
- **Conflicts, field validation, rate limits, stale data, session expiry** (State lab only). The commit route answers only "saved", "gone" (already left the Outbox) or an error. Needed for the designed states: a distinct conflict result for `edit_send` (with the other admin's version), per-field errors (subject length, empty message), a 429 with retry-after, and a `lastUpdated` time. Until then an edit that lands on a changed send counts as "gone", and an empty subject or message is sent as-is.
- **Undo window on the server.** Undo is client-only. An action still held at 10:30 AM misses the run (a held delete would still send). Needed: flush or refuse holds near the run (open question in docs/backend/outbox.md).

## Wiring to check

- `src/app/api/outbox/commit/route.ts:35`: when several changes come in one request (the `pagehide` flush), the first error returns 500 for the whole batch even though earlier changes were saved. Per-change results would be safer.
- `src/app/api/outbox/commit/route.ts:45`: an `edit_send` that fails with `55000` is counted as "gone". That's right for "already sent", but a send removed by another admin also reads "That email had already changed".
- `FailureAlert` and the Couldn't send rows now say what the backend does: our failure is final after 3 tries ("It failed 3 times, so we've stopped trying"), and a bounce stops all email to the address and isn't resent. The old copy promised "We'll try again tomorrow" and "select Resend".
- Edited subjects are saved as plain text (`subject_override`), so formatting in a subject is lost on save. Bodies keep their formatting.
- Editing uses the product editor (`@/features/email-editor`, with the saved footer and no image or file uploads), because the design editor only takes a fixed sample footer. On demo data the design editor is used. Keep `src/features/email-editor` while the Outbox needs it.
- Keepalive on tab close: the spec caps all keepalive requests in flight at 64 KB together, not each one, so a very large held approve (several hundred emails) closed within its 9-second Undo may still lose its later chunks in browsers that enforce the total. Nothing can report that. Closing the tab within 9 s of a bulk approve is the only case; a server-side hold (see Needs backend) would remove it.
- Row dates and the calendar both count from the server's today (`initial.today`), not the device clock.
- Sent emails older than today aren't loaded. The calendar starts at today and the member panel shows today onwards, so nothing on screen needs them.

## Migrations this section needs

- `20261111000000_automatic_emails`, `20261112000000_automatic_emails_editor`, `20261119000000_outbox` (RPCs, `email_runs`, `removed` reason).
- `20261124000000_email_footer` (`email_footer`; falls back to the default footer without it).
- No dependency on the migrations missing from sdc-dev (`tag_colors`, `split_automatic_email`, `admin_notifications`, `referral_names`).

## Copy to confirm
- "Why this email" now uses the shared reasons (`features/automatic-emails/why.ts`): "Has Volunteer and Board" instead of "Has the tag …" / "Has one of the tags …", and "Every member gets this email" instead of "Any member". When the person no longer has the email's tags, no who-line shows (nothing true to say; no copy exists for it).

- Couldn't send rows: "Address bounced · emails to it have stopped", "Our error · failed 3 times".
- Email view, our failure: "The problem is on our side. It failed 3 times, so we've stopped trying. If it still needs to go, send it yourself from Gmail."
- Email view, bounce: "It may have a typo, or the inbox may be closed. We've stopped all emails to it, so this one won't be sent again. Once {first}'s address is updated, their next emails will go out."

- "That email had already changed. The Outbox is up to date now." / "N emails had already changed. The Outbox is up to date now." (from the old built Outbox; the design has no real-data version of this).
- "Couldn't approve the email", "Couldn't delete N emails", "Couldn't save your edits": the design's failure toasts, now also used when a held change fails up to 9 seconds after the action.
- "Why this email" for triggers the design didn't have: "… joining through a referral", "… joining without a referral", "… after they refer someone" ("Referred someone"), "… after someone they referred joins" ("Their referral joined").
- "About this member" now also shows for a real person with no first name on file.
