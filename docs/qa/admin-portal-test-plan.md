# Potluck admin portal: QA test plan

For the handoff to SDC on Wednesday 2 Dec 2026. After that nobody fixes bugs, so this plan tries to cover every use case and every way each one can go wrong.

Sources: `AGENTS.md`, `docs/backend/launch-gaps/` (what's wired, what's hidden in production), `docs/product/client-meeting-2026-11-27-implications.md` (SDC's decisions), `docs/backend/*.md` and the screens on `gaurav/admin-launch` as of 27 Nov.

## How to use this plan

Each test has:
- **ID**: area prefix and number. Quote it in bug reports.
- **Steps** and **Expected**.
- **Type**: happy path, edge case, failure mode, permissions, accessibility or mobile.
- **P**: P0 must pass before handoff. P1 should pass. P2 is nice to have.
- **Where**:
  - **demo**: https://potluck-admin-demo.vercel.app. No sign-in, fake data, saves don't persist and changes on one page don't show on another.
  - **real**: signed in against sdc-dev or production. sdc-dev is missing three migrations (tag colours, split automatic email, the bell), so Automatic emails and the bell show their error state there. Test those on a database with every migration applied.
  - **blocked: …**: the backend gap that stops it, named as in `docs/backend/launch-gaps/`. Run it once the gap is closed. Until then, check the UI is hidden in production and file nothing.

Stories marked **New: verify after today's merge** cover work landing on 27 Nov: the tags page, tier on People, notification filters, the refer link in the footer and the survey response panel. Run them after the merge. If the feature isn't there yet, skip them.

**Test data to set up on real:** at least two admin accounts, two browsers (or a normal and a private window), 20+ people with mixed tags, one person with a very long name (80+ characters, no spaces), one with an accented name (Zoë Ñúñez-Ågård), one unsubscribed person, one with no first name, a PayPal sandbox buyer, and an inbox on `EMAIL_TEST_ALLOWLIST` so sent emails can be checked.

**How to fake failures:**
- *Network drop:* DevTools → Network → Offline, or pull Wi-Fi, right after pressing save.
- *Slow network:* DevTools → Network → Slow 3G.
- *Session expiry:* in another tab, sign out (or delete the `sb-` cookies), then act in the first tab.
- *Two admins:* two browsers signed in as different admins. *Two tabs:* same admin, two tabs.
- *Phone:* DevTools device toolbar at 360 × 740, and one real phone.
- *Keyboard only:* unplug or ignore the mouse; Tab, Shift+Tab, Enter, Space, Escape, arrows.

---

## Smoke test (30 minutes)

Run this first on every new deploy. All P0. If any fails, stop and file it before running the rest.

| # | Do | Expect | Test |
|---|---|---|---|
| 1 | Open `/admin` signed out | Sent to `/login/admin`; sign-in link arrives; it signs you in to People | AUTH-01, AUTH-02 |
| 2 | Visit every sidebar item | Each page loads with no error screen; sidebar shows the current page | SHELL-01 |
| 3 | People: add a person | They appear and their panel opens; Activity shows "Joined" | PPL-01 |
| 4 | Tag them, untag them, create a tag while tagging | Chips update at once and survive a reload | TAG-01, TAG-02 |
| 5 | Search People by part of a name and by email; apply a tag filter; reload | Same results after reload (view is in the URL) | PPL-10, PPL-12 |
| 6 | Write a note, reload | Note is still there | PPL-30 |
| 7 | Unsubscribe the person from the panel | Status says unsubscribed; Activity shows "By an admin" | PPL-40 |
| 8 | Outbox: open an email for review, approve it, wait 10 s, reload | It shows as approved/scheduled | OUT-01, OUT-02 |
| 9 | Outbox: edit an email's subject, save, reload | Edit kept; marked edited | OUT-20 |
| 10 | Automatic emails: create a new email, type a subject, wait for "Saved", reload | Draft is there with the subject | AE-01, AE-02 |
| 11 | Publish it with a Must have tag | Publish succeeds; "N members will get this" shows | AE-10, AE-30 |
| 12 | Payments: Overview, Transactions, Tiers load; download spreadsheet | Numbers show (or "No payments yet"); file opens in Excel | PAY-01, PAY-20 |
| 13 | Payments → Tiers: add a tier, rename it, reorder, delete it | Each change sticks after reload | PAY-40 to PAY-44 |
| 14 | Signup links: create one; copy link; open it in a private window | Link opens `/join?source=…`; Clicks goes up by 1 | SL-01, SL-10 |
| 15 | Community survey: edit a question, publish | Version number goes up by one | CS-20, CS-22 |
| 16 | Open a `/survey/<token>` link, answer, finish | Thanks page; response shows on Responses | SV-01, CS-40 |
| 17 | Open a `/refer/<token>` link, refer a test address with "Email them for me" | "Thanks for inviting …" | REF-01 |
| 18 | Admins: invite a second admin; they sign in | They show as Active | ADM-01, ADM-03 |
| 19 | Settings: change your name, edit the footer, save, reload | Both saved; footer still has its unsubscribe and cancel links | SET-01, SET-10 |
| 20 | Bell: open it after step 3 | "{name} joined" shows; clicking the name opens their panel | NOT-01, NOT-10 |
| 21 | Ctrl K: search the new person, open them | Their panel opens | CK-01 |
| 22 | Trigger the daily run (`?force=1`) with an approved email to an allowlisted inbox | Email arrives, footer at the bottom, unsubscribe link present | OUT-60, FTR-01 |
| 23 | Click the email's unsubscribe link | Unsubscribe page opens without sign-in | FTR-02 |
| 24 | People at 360 px wide: open a panel, close it, scroll | Nothing cut off; page still scrolls | PPL-90, X-30 |
| 25 | Delete the test person | Dialog needs "I understand"; they leave the list; payments stay | PPL-50 |

---

## 1. Sign-in, session and the shell (AUTH, SHELL)

### Story: As an admin, I want to sign in with my own email so that only SDC staff see member data.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AUTH-01 | Signed out, open `/admin/people` | Redirected to `/login/admin`; after sign-in you land back on People | permissions | P0 | real |
| AUTH-02 | Enter an admin's email on `/login/admin`, open the emailed link | Signed in; sidebar shows your name | happy path | P0 | real |
| AUTH-03 | Enter an email that isn't an admin's (a member's, or a stranger's) | Same neutral message as for an admin; no hint whether the address exists; no access after any link | permissions | P0 | real |
| AUTH-04 | Open a sign-in link more than 1 hour old | Clear "link expired" message with a way to get a new link | edge case | P1 | real |
| AUTH-05 | Open the same sign-in link twice | Second use fails clearly; no crash | edge case | P2 | real |
| AUTH-06 | Signed in as admin, open the link in another browser | Works there too, or fails with a clear message; never signs in a different person | edge case | P2 | real |
| AUTH-07 | Remove an admin while they are signed in (second browser), then have them click anything | Next action or page load sends them to sign-in; no data shown | permissions | P0 | real |
| AUTH-08 | Wait for the session to expire (7 days, or delete cookies), then press Save on any page | Signed-out message or redirect to sign-in; nothing claims to have saved | failure mode | P0 | real |
| AUTH-09 | Demo URL: open `/admin` | Opens with no sign-in and no sign-out button; State lab not shown | happy path | P1 | demo |
| AUTH-10 | Production: confirm demo data never appears even if `NEXT_PUBLIC_DEMO_DATA` is set | Real data and sign-in only | permissions | P0 | real |
| AUTH-11 | Keyboard only: sign in | Email field focused or reachable first; Enter submits; focus ring visible | accessibility | P1 | real |
| AUTH-12 | 360 px: sign-in page | Fits with no sideways scroll; button full width or reachable | mobile | P1 | real |

### Story: As an admin, I want a clear sidebar so that I can reach every section.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SHELL-01 | Click each sidebar item: People, Outbox, Payments, Automatic emails, Signup links, Community survey, Admins, Settings, Documentation | Each loads; the current item is marked with more than colour | happy path | P0 | demo + real |
| SHELL-02 | Open `/admin/nonsense` | Admin not-found page with a way back | edge case | P1 | demo + real |
| SHELL-03 | Open `/admin` | Goes to the default section (People) | happy path | P1 | demo + real |
| SHELL-04 | Open Documentation | Guides are listed and open (filled in before handoff) | happy path | P0 | real |
| SHELL-05 | Break one page's data (e.g. sdc-dev Automatic emails) | That page shows "Couldn't load…" with Try again; the sidebar still works | failure mode | P1 | real |
| SHELL-06 | 360 px: open and close the sidebar menu on each page | Menu opens over the page, closes on pick and on Escape; page scrolls afterwards | mobile | P0 | demo + real |
| SHELL-07 | Keyboard: Tab from the top of any page | Skip link or sidebar first, then page content; focus never lost or hidden | accessibility | P1 | demo + real |
| SHELL-08 | Switch the OS to dark mode, and Settings → Theme | Every page readable; no white flashes; text contrast holds | accessibility | P2 | demo + real |
| SHELL-09 | Turn on reduced motion in the OS | Panels and toasts appear without sliding | accessibility | P2 | demo |
| SHELL-10 | Close a dialog or popover on any page (Add person, tag popover) and try to scroll | Page scrolls; clicks work (SDC's "can't scroll" report from 27 Nov) | failure mode | P0 | demo + real |

---

## 2. People (PPL)

### Story: As an admin, I want to add a person by hand so that people who joined in person are on the list.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-01 | Add person: first name, last name, email | Added toast; their panel opens; Activity shows Joined; join emails start (Outbox) | happy path | P0 | demo + real |
| PPL-02 | Add a person whose email is already on the list (any case: `ANA@x.org` vs `ana@x.org`) | Error on the email field naming the clash; no second person | edge case | P0 | real |
| PPL-03 | Add "Mary Ann" / "Smith" | Saved as first "Mary Ann", last "Smith" (known: backend splits at first space, giving "Mary" / "Ann Smith"; file if still wrong) | edge case | P1 | real |
| PPL-04 | Add with an invalid email ("ana@", "ana x@y.org") | Field error says what's wrong; nothing saved | edge case | P1 | demo + real |
| PPL-05 | Add with an 80+ character name and no spaces | Saved; list row, panel title and toast truncate or wrap without breaking layout | edge case | P1 | demo + real |
| PPL-06 | Add with accents and apostrophes (Zoë O'Brien-Ñúñez) | Saved and shown exactly; search finds "zoe" and "obrien" if search is accent-folded | edge case | P2 | real |
| PPL-07 | Press Add, go offline before it returns | Error toast; the person isn't shown as added; online again and retry works without a duplicate | failure mode | P0 | real |
| PPL-08 | Undo straight after adding | Person removed again | happy path | P2 | real |
| PPL-09 | Keyboard: open Add person, fill, submit, close | Dialog focused on itself (not a button); Tab order is logical; Escape closes; focus returns to the Add button | accessibility | P1 | demo + real |

### Story: As an admin, I want to find people fast so that I can answer a question in seconds.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-10 | Search by part of first name, last name, email, tag | Matching rows only; count in the title updates | happy path | P0 | demo + real |
| PPL-11 | Search for nothing that exists | Filtered empty state with a way to clear search (not the "no people yet" state) | edge case | P0 | demo + real |
| PPL-12 | Apply search, a tag filter, sort and page 2; reload; copy the URL to another browser | Exactly the same view returns | happy path | P0 | demo + real |
| PPL-13 | Tags filter with two tags; Not tagged filter | "Any of" behaviour as labelled; Not tagged removes people with that tag | happy path | P1 | demo + real |
| PPL-14 | Joined filter: before, after, between | Inclusive/exclusive as labelled; reversed dates still work | edge case | P1 | demo + real |
| PPL-15 | Membership filter: Subscribed, Unsubscribed | Counts add up to the total | happy path | P1 | real |
| PPL-16 | Membership filter shows Cancelled and Added without payment | Hidden in production | edge case | P1 | blocked: Cancel membership, "Added without payment" (people.md) |
| PPL-17 | Interests, Ways to help, Location, Availability filters | Hidden in production | edge case | P2 | blocked: Intake form (people.md) |
| PPL-18 | Quick search help | Real data says "Try subscribed or unsubscribed" (no "cancelled") | edge case | P2 | real |
| PPL-19 | Brand-new database with no people | "No people yet" empty state with Add person and Import, not the filtered state | edge case | P0 | real |
| PPL-20 | Sort by each sortable column, both directions | Order is right; ties stable; long names don't break columns | happy path | P1 | demo + real |
| PPL-21 | Keyboard: `/` focuses search, J/K or arrows move rows, Enter opens, X/Space selects, Escape clears | All work; nothing fires while typing in a field | accessibility | P1 | demo + real |
| PPL-22 | 5,000+ people (seed a copy of the database) | List loads in under ~5 s; search and filters stay responsive; paging works | edge case | P0 | real (seeded) |
| PPL-23 | Lifetime contribution column with 5,000 people and 20,000 payments | Page still loads (known: all payment rows load; slow at tens of thousands) | edge case | P1 | real (seeded) |

### Story: As an admin, I want to see one person's whole story so that I know who they are.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-25 | Click a row | Panel opens with name, email, tags, note, Activity, Payments; URL gets `?person=<id>` | happy path | P0 | demo + real |
| PPL-26 | Press Back after opening a panel | Panel closes, list stays where it was | happy path | P1 | demo + real |
| PPL-27 | Open `?person=<id>` for someone who was deleted | "That person isn't on the list anymore" | edge case | P1 | real |
| PPL-28 | Panel details fail to load (go offline then open a row) | "Couldn't load this person" with Try again; list still usable | failure mode | P1 | real |
| PPL-29 | Activity: a person who joined by referral, got emails, was tagged, unsubscribed | Each event shows with who and when, newest first; "Referred by X" on Joined | happy path | P1 | real |
| PPL-30 | Write a note, click away, reload | Note saved; tooltip says who wrote it | happy path | P0 | demo + real |
| PPL-31 | Clear the note completely and save | Note deleted; empty note prompt shows | edge case | P1 | real |
| PPL-32 | Two admins edit the same person's note at once | The later save wins with no crash (no conflict warning exists; known) | edge case | P2 | real |
| PPL-33 | Note with 5,000 characters and emoji | Saves or shows a clear length error | edge case | P2 | real |
| PPL-34 | Go offline, edit the note, save | Error toast; your text stays in the box | failure mode | P0 | real |
| PPL-35 | Payments tab for a PayPal member | Their payments, newest first, labelled Online | happy path | P1 | real |
| PPL-36 | Record, edit, delete a cash or e-transfer payment with a tier | Hidden in production | happy path | P0 | blocked: Record, edit and delete payments + tier field (people.md; meeting "Record payment with a tier") |
| PPL-37 | Edit person (pencil): name, email | Hidden in production; to change email, remove and re-add | edge case | P1 | blocked: Edit person (people.md) |
| PPL-38 | Click an email in Activity to read its body | Plain line, not clickable, in production | edge case | P2 | blocked: Email bodies in Activity (people.md) |
| PPL-39 | J/K with the panel open | Moves to next/previous person; URL updates without piling up Back history | accessibility | P2 | demo + real |

### Story: As an admin, I want to unsubscribe someone who asks by phone so that they stop getting emails.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-40 | Panel ⋯ → Unsubscribe from emails | Status unsubscribed; Activity "By an admin"; their upcoming Outbox emails drop out | happy path | P0 | real |
| PPL-41 | Select 3 people → Unsubscribe | All three unsubscribed; one toast | happy path | P1 | real |
| PPL-42 | Unsubscribe someone already unsubscribed | No error, nothing changes | edge case | P2 | real |
| PPL-43 | Select 450 people → Unsubscribe | Sent in batches of 200; all done; one toast | edge case | P1 | real (seeded) |
| PPL-44 | Same as PPL-43, go offline after the first batch | Failed-save toast; list re-reads and shows what changed; nothing claims all 450 | failure mode | P1 | real (seeded) |
| PPL-45 | Undo after unsubscribe | Plain toast in production (no Undo) | edge case | P2 | blocked: Undo (people.md) |
| PPL-46 | Unsubscribed person gets a legally required email (Also send to unsubscribed) | They still get it | happy path | P0 | real |

### Story: As an admin, I want to delete a person who asks to be forgotten so that we keep only what we must.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-50 | Delete one person from the panel | Dialog says tags, notes and activity will be deleted, payments stay; needs "I understand"; person leaves the list | happy path | P0 | demo + real |
| PPL-51 | After delete: check notes, tags, activity, email subscription are gone in the database; payments remain under "Deleted person" | All gone except payments | happy path | P0 | blocked: `delete_people` (people.md, launch blocker) |
| PPL-52 | Delete a person with a live PayPal subscription | PayPal subscription cancelled first; no more charges | happy path | P0 | real (PayPal sandbox) |
| PPL-53 | Delete a person whose PayPal subscription is still `pending` (they never approved), then approve it in PayPal | PayPal must not start billing | failure mode | P0 | blocked: PayPal cancel for `pending` (payments.md, Backend fixes 1) |
| PPL-54 | Type "i understand" or "I understand " (case, spaces) | Accepted or refused consistently; button explains why it's disabled | edge case | P2 | demo + real |
| PPL-55 | Bulk delete 250 people | Batches of 200; all removed | edge case | P1 | real (seeded) |
| PPL-56 | Delete a person, then add the same email again | New person created cleanly | edge case | P1 | real |
| PPL-57 | Two admins: A deletes a person while B has their panel open, then B edits the note | B gets a clear error or the not-found state, no crash | edge case | P1 | real |
| PPL-58 | Delete yourself (an admin who is also a member) | Allowed or refused with a clear reason; you stay signed in as admin | permissions | P2 | real |

### Story: As an admin, I want to cancel someone's membership for them so that their benefits stop at once.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-60 | Panel ⋯ → Cancel membership | Hidden in production | happy path | P0 | blocked: Cancel membership (people.md, member-directory.md) |
| PPL-61 | Once built: cancel takes effect now, PayPal stops, person stays with "Cancelled" badge, history kept | As described; no refund wording anywhere | happy path | P0 | blocked: Cancel membership |
| PPL-62 | Demo: cancel a person | Cancelled badge and banner; copy says immediate, no "end of the month", no refund line | happy path | P0 | demo |

### Story: As an admin, I want to import people from a spreadsheet so that a sign-in sheet becomes members.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-70 | Download template, fill 10 rows with tags, import | "Added 10"; tags created and applied; join emails off; joined today | happy path | P0 | real |
| PPL-71 | File with emails already on the list (different case) | Those are skipped, not duplicated; existing people get the file's tags | edge case | P0 | real |
| PPL-72 | File with duplicate emails inside it | One person per email | edge case | P1 | real |
| PPL-73 | File with bad rows (no email, bad email, blank lines) | Bad rows named with a reason; good rows still import | edge case | P1 | demo + real |
| PPL-74 | File over 1,000 rows | Refused with "split the file" | edge case | P1 | demo + real |
| PPL-75 | Excel file saved as CSV with a BOM, semicolons, quoted commas | Parsed right or a clear error | edge case | P1 | real |
| PPL-76 | Not a spreadsheet (a PDF renamed .csv) | Clear error, nothing imported | failure mode | P2 | demo + real |
| PPL-77 | Tag step fails after people are added (offline at the right time) | "Added X" then failed-save toast; people stay; missing tags don't show | failure mode | P2 | real |

### Story: As an admin, I want to export and copy emails so that I can work outside Potluck.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-80 | Export with a filter on | Spreadsheet has only the filtered people; opens in Excel with accents intact | happy path | P0 | demo + real |
| PPL-81 | A name starting with `=`, `+`, `-` or `@` | Exported with a leading apostrophe; no formula runs in Excel | edge case | P1 | real |
| PPL-82 | Copy emails for 300 selected people | Clipboard has 300 addresses; toast says how many | happy path | P1 | demo + real |
| PPL-83 | "Cancelled" column in the export | Not present in production | edge case | P2 | real |

### Story: As an admin on my phone, I want People to work at 360 px so that I can look someone up at an event.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-90 | 360 px: search, filter, open a panel, close it | Panel full width; close button reachable; no sideways scroll | mobile | P0 | demo + real |
| PPL-91 | 360 px: add a person, tag them | Dialogs fit; keyboard doesn't hide the Save button | mobile | P1 | demo + real |
| PPL-92 | 360 px: selection bar with 5 selected | Bar fits; every action reachable | mobile | P1 | demo + real |
| PPL-93 | Long name and 8 tags at 360 px | Wraps; nothing overlaps | mobile | P2 | demo + real |

### Story (New: verify after today's merge): As an admin, I want to see each person's tier on People so that I know what they pay for.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PPL-95 | Open People; look for the tier on rows and in the panel | Tier name shows for PayPal members; "No tier" (or blank) for others, with a text label not colour alone | happy path | P0 | demo + real |
| PPL-96 | Filter or sort by tier, if offered; reload | View restored from the URL | happy path | P1 | demo + real |
| PPL-97 | Rename a tier on Payments, then reopen People | New name shows | edge case | P1 | real |
| PPL-98 | Delete (archive) a tier that people are on | Those people still show the old tier name, marked as no longer offered | edge case | P1 | real |
| PPL-99 | Manual (cash) member's tier | Blank until Record payment with a tier lands | edge case | P1 | blocked: Record payment with a tier |

---

## 3. Tags (TAG)

### Story: As an admin, I want to tag people so that I can group them (donors, volunteers, organisations).

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| TAG-01 | Panel: add an existing tag, remove it | Chip appears/disappears at once; Activity logs who did it | happy path | P0 | demo + real |
| TAG-02 | Type a new tag name in the picker and create it | Tag created and applied; available everywhere | happy path | P0 | demo + real |
| TAG-03 | Create a tag that exists in another case ("board" vs "Board") | Existing tag used; no duplicate | edge case | P1 | real |
| TAG-04 | Select 20 people → Tags → add one, remove another | All 20 updated; one toast; Undo reverses | happy path | P0 | demo + real |
| TAG-05 | Bulk tag 600 people | Batches of 200; all tagged | edge case | P1 | real (seeded) |
| TAG-06 | Go offline, add a tag | Chip goes back; failed-save toast | failure mode | P0 | real |
| TAG-07 | Tag with a 100-character name, and with emoji | Saves or clear limit; chips truncate with full name on hover | edge case | P2 | real |
| TAG-08 | Tags show in one order everywhere (colour, then A to Z) | Same order on People, panel, Automatic emails, filters | happy path | P2 | demo + real |
| TAG-09 | Keyboard: open tag picker, arrow through, Enter to pick, Escape to close | Works; focus returns to the trigger | accessibility | P1 | demo + real |
| TAG-10 | Create an "Organisation" tag and tag an org's two reps | Both tagged; filterable (how SDC handles organisation memberships) | happy path | P1 | real |

### Story: As an admin, I want to rename, recolour and delete tags so that the list stays tidy.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| TAG-20 | Tag manager: rename a tag | Renamed everywhere; automatic emails using it still work (stored by id) | happy path | P0 | real |
| TAG-21 | Rename to a name that exists | Field error; nothing changes | edge case | P1 | real |
| TAG-22 | Change a tag's colour | Colour changes; the chip also has text (never colour alone) | happy path | P1 | real (migration `tag_colors`) |
| TAG-23 | sdc-dev without the tag colours migration | Tags load without colours; changing colour shows an error toast | failure mode | P2 | real (sdc-dev) |
| TAG-24 | Delete an unused tag | Removed from everyone; plain toast (no Undo in production) | happy path | P1 | real |
| TAG-25 | Delete a tag an automatic email starts from or lists | Refused: "An automatic email starts from this tag, so it can't be deleted" | edge case | P0 | real |
| TAG-26 | Two admins: A renames a tag while B is tagging with it | B's tag still applies (by id); B sees the new name after refresh | edge case | P2 | real |

### Story (New: verify after today's merge): As an admin, I want a tags page so that I can manage all tags in one place.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| TAG-30 | Open `/admin/tags` (and every link to it) | Every tag with its colour and how many people have it | happy path | P0 | demo + real |
| TAG-31 | Rename, recolour, delete from it | Same rules as TAG-20 to TAG-25 | happy path | P0 | demo + real |
| TAG-32 | Click a tag's count | Opens People filtered to it (`?tags=…`) | happy path | P1 | demo + real |
| TAG-33 | No tags yet | Empty state that says how to make one | edge case | P1 | real |
| TAG-34 | 200 tags | Page still usable; search or scroll works | edge case | P2 | real (seeded) |
| TAG-35 | 360 px and keyboard only | Fits; every action reachable by keyboard with visible focus | mobile | P1 | demo + real |

---

## 4. Outbox (OUT)

Emails go out once a day at about 10:30 am Waterloo Region time (the cron can start any time between 10:00 and 10:59). Approve, delete and edit are held in the browser for a 9-second Undo before they're sent to the server.

### Story: As an admin, I want to review emails before they go so that nothing wrong reaches members.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| OUT-01 | Open Outbox | For review list on the left; calendar of today + 30 days; counts per day | happy path | P0 | demo + real |
| OUT-02 | Open an email for review, Approve, wait 10 s, reload | Shows as approved/scheduled after reload | happy path | P0 | demo + real |
| OUT-03 | Approve, then Undo within 9 s | Back in For review; nothing saved | happy path | P1 | demo + real |
| OUT-04 | Select 30 emails → Approve | Confirm dialog with the count; all approved | happy path | P1 | demo + real |
| OUT-05 | Delete an email (one person's send) | Gone from Outbox; that person won't get it; the template is untouched | happy path | P0 | demo + real |
| OUT-06 | Switch tabs For review / All / Couldn't send; reload | Tab restored from `?tab=` | happy path | P1 | demo + real |
| OUT-07 | Template filter: show one automatic email's sends | Only those; count matches | happy path | P2 | demo + real |
| OUT-08 | An email past its send day still waiting for review | Stays in For review as "N days late"; never expires on its own | edge case | P1 | real |
| OUT-09 | "Why this email" on a send | Names the trigger (joined, referral, tag added) and the date | happy path | P2 | demo + real |
| OUT-10 | Click a person's name in an email | Member panel opens with their other emails from today on | happy path | P2 | demo + real |
| OUT-11 | Nothing to review | "Nothing to review" empty state, not an error | edge case | P0 | demo + real |
| OUT-12 | Day with 300 sends | List and calendar load; scrolling smooth | edge case | P1 | real (seeded) |
| OUT-13 | Keyboard: move through the list, open, approve (A), delete, Escape back | All reachable; shortcuts don't fire while typing in the editor | accessibility | P1 | demo + real |
| OUT-14 | 360 px: list, open email, approve | Email view replaces the list; Back returns; buttons reachable | mobile | P1 | demo + real |

### Story: As an admin, I want to edit one person's email so that I can personalise it, knowing it no longer follows the template.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| OUT-20 | Edit subject and message for one send, save | Marked edited; reload keeps it | happy path | P0 | demo + real |
| OUT-21 | After OUT-20, change that automatic email's template in Automatic emails | The edited send keeps your text (template link severed); unedited sends show the new template | edge case | P0 | real |
| OUT-22 | Reset to original template | Edit gone; send follows the template again, including later template changes | happy path | P0 | real |
| OUT-23 | Edit a subject with bold or a chip | Saved as plain text (formatting in subjects is dropped; known); chips still fill in | edge case | P2 | real |
| OUT-24 | Edit message to empty, or subject to empty, and save | Should be refused with a field error; today it's sent as-is (known: no validation) | edge case | P1 | real |
| OUT-25 | Edit an email that has the Community survey link chip | Chip stays a chip; the sent email still has its personal survey link | edge case | P0 | real |
| OUT-26 | Edited send: personal text fills in (first name) | Right name; "there" when no first name | happy path | P1 | real |
| OUT-27 | Images or attachments in the Outbox editor | No upload buttons in production | edge case | P2 | real |

### Story: As an admin, I want saving in Outbox to be safe so that a dropped connection or a second admin can't lose or double an action.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| OUT-30 | Approve, go offline before 9 s pass | After the hold, "Couldn't approve the email" with Try again; the email goes back to For review | failure mode | P0 | real |
| OUT-31 | Save edits offline | "Couldn't save your edits"; your text is kept on screen | failure mode | P0 | real |
| OUT-32 | Approve, then click another sidebar page within 9 s | Change sent at once; on failure the toast shows on the new page | failure mode | P1 | real |
| OUT-33 | Approve, close the tab within 9 s, reopen | Approval saved | failure mode | P1 | real |
| OUT-34 | Bulk approve 400, close the tab within 9 s | Ideally all saved; known risk that later chunks are lost | failure mode | P2 | real |
| OUT-35 | Two admins: A deletes a send, B approves the same send | B gets "That email had already changed. The Outbox is up to date now."; list refreshes | edge case | P0 | real |
| OUT-36 | Two admins edit the same send | Second save reads "already changed" (no merge view; known) | edge case | P1 | real |
| OUT-37 | Two tabs, same admin: approve in one | Other tab updates on refresh; no double send | edge case | P2 | real |
| OUT-38 | Approve or edit at 10:29 so the 9 s hold crosses the run | Known risk: a held change can miss the run. Note what happens; don't file | edge case | P2 | real |
| OUT-39 | Session expires, then approve | Signed-out note or redirect; nothing claims success | failure mode | P0 | real |
| OUT-40 | Offline banner | Shows when offline; actions disabled with a reason; returns when online | failure mode | P1 | demo + real |
| OUT-41 | Part of Outbox fails to load (sent today) | Only the calendar says "Couldn't load" with Try again; the list works | failure mode | P2 | real |
| OUT-42 | Footer read fails | Default footer shown; page still works | failure mode | P2 | real |

### Story: As an admin, I want to see emails that couldn't send so that I can follow up.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| OUT-50 | Platform failure (e.g. bad SMTP password) on the daily run | Couldn't send tab appears with the reason; bell shows "N emails couldn't send" | failure mode | P1 | real (staging) |
| OUT-51 | A bounced address | Known: Gmail never reports bounces, so the send shows as sent and the bounce arrives in the sdcentre inbox. Someone unsubscribes the address by hand | edge case | P1 | real |
| OUT-52 | Resend on a bounced send | Not offered in production (no retry); a bounced selection offers Delete only | edge case | P1 | blocked: Resend (outbox.md) |
| OUT-53 | FailureAlert copy says "We'll try again tomorrow at 10:30 AM" | Check whether a third failure is really retried; if not, the copy is wrong (known open question) | edge case | P2 | real |
| OUT-54 | No sends have failed | Couldn't send tab is hidden | edge case | P2 | demo + real |

### Story: As an admin, I want the daily run to send exactly what Outbox showed so that members get the right email once.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| OUT-60 | Approve a send to an allowlisted inbox; call `/api/automatic-emails/run?force=1` with the cron secret | Email arrives once, with subject, body, personal text, footer and unsubscribe link; Outbox shows it sent | happy path | P0 | real (staging) |
| OUT-61 | Call the run URL without the secret | Refused (401) | permissions | P0 | real |
| OUT-62 | Run twice in one day | Second run sends nothing new | edge case | P0 | real (staging) |
| OUT-63 | Person loses the qualifying tag before send day | Not sent; recorded as no longer matched | edge case | P0 | real |
| OUT-64 | Person unsubscribes before send day | Not sent (unless Also send to unsubscribed) | edge case | P0 | real |
| OUT-65 | Person joins at 2 pm with delay 0 | Goes out the next morning | edge case | P1 | real |
| OUT-66 | Outside production, a non-allowlisted address | Only logged, never emailed | permissions | P0 | real (preview) |
| OUT-67 | Footer changed in Settings after an email was queued | The sent email has the new footer | edge case | P1 | real |
| OUT-68 | More sends than fit in 50 seconds | The rest go in the next run; none lost or doubled | edge case | P2 | real (seeded) |
| OUT-69 | Missed run (cron didn't fire) | Nothing notices today (known); sends wait for the next run | failure mode | P2 | real |

---

## 5. Automatic emails (AE)

Who gets an email: **Send to** = has any of these tags ("can have"). **Must have** = has every one of these tags. **Exclude** = has none of these ("must not have"), and Exclude always wins. Different kinds combine with AND. The joined date narrows further. Only members match.

### Story: As an admin, I want to write an automatic email so that new members hear from SDC without me sending each one.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-01 | New email; type a name and subject | Nothing saved until the first change; then the URL changes to `?email=<id>` without a reload | happy path | P0 | demo + real |
| AE-02 | Type, wait, reload | "Saved" shows; everything kept | happy path | P0 | demo + real |
| AE-03 | Write a body with bold, a list, a link and personal text chips (First name) | Preview fills in a sample person; backup text used when blank | happy path | P0 | demo + real |
| AE-04 | Change the backup text for First name | Saved; preview uses it; a failure puts the old value back with a toast | happy path | P1 | real |
| AE-05 | Pick each trigger: joins (any, with referral, without), refers someone, their referral joins, tag added | Personal text that doesn't fit the trigger is flagged | happy path | P1 | demo + real |
| AE-06 | Delay: same day, 3 days, 2 weeks, 11 months | Saved; the plain sentence says when it sends | happy path | P1 | demo + real |
| AE-07 | Delay over the limit (400 days, 6 years) | Not saved; Publish blocked with "shorten the delay to 365 days or less" (or the unit's maximum) | edge case | P1 | demo + real |
| AE-08 | Review mode on | Sends wait in Outbox For review | happy path | P0 | real |
| AE-09 | Description line | Shows under the name on the list | happy path | P2 | demo + real |

### Story: As an admin, I want to publish and unpublish safely so that I control what's live.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-10 | Publish a complete email | Confirm dialog with who gets it; published toast; status Published | happy path | P0 | demo + real |
| AE-11 | Publish a tag email with no tag | Blocked: "To publish: pick a tag" | edge case | P0 | demo + real |
| AE-12 | Publish with an empty subject or body | Blocked with the reason | edge case | P1 | demo + real |
| AE-13 | Unpublish an email with edited, approved and waiting sends | Dialog lists each count; afterwards those sends stop | happy path | P0 | real |
| AE-14 | Republish after unpublishing | Works; the "N members missed this email" line is hidden in production | edge case | P1 | blocked: `automatic_email_missed` (automatic-emails.md) |
| AE-15 | Publish offline | Error in the dialog; still a draft | failure mode | P0 | real |
| AE-16 | Edit a published email's text | Autosaves; unedited Outbox sends pick up the change; edited sends don't (see OUT-21) | edge case | P0 | real |
| AE-17 | Send test to my inbox | Hidden in production | happy path | P1 | blocked: Send test to my inbox (automatic-emails.md) |
| AE-18 | Images and attachments | No Image or Attach buttons in production | edge case | P2 | blocked: Images and attachments (automatic-emails.md) |

### Story: As an admin, I want to choose exactly who gets an email (tags and dates) so that the right people get it.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-20 | Send to: Volunteer, Board | People with either tag get it | happy path | P0 | real |
| AE-21 | Must have: Volunteer and Board | Only people with both | happy path | P0 | real |
| AE-22 | Exclude Lapsed, plus Send to Volunteer | A volunteer who is also Lapsed doesn't get it (Exclude wins) | happy path | P0 | real |
| AE-23 | Put the same tag in Send to and Exclude | The editor moves it and never holds it in both | edge case | P1 | demo + real |
| AE-24 | A tag email (starts from tag X) that also lists X in Exclude | X is ignored in its own lists; the editor says so | edge case | P1 | demo + real |
| AE-25 | Joined before / after / between, including reversed dates and one end blank | Matches the plain sentence shown | edge case | P1 | real |
| AE-26 | No conditions | Every member gets it | happy path | P1 | real |
| AE-27 | Shortcuts in the tag box: "-tag" to Exclude, "+tag" or "must have tag" to Must have | Moves the tag to the right row | accessibility | P2 | demo + real |
| AE-28 | Tag someone so they newly match a published email | They appear in Outbox (if their send date is still ahead) | edge case | P0 | real |
| AE-29 | Remove the tag before send day | They drop out; recorded as no longer matched | edge case | P0 | real |
| AE-30 | "N members will get this" on a published email with 1,500 queued sends | Count is right (not capped at 1,000); each person counted once | edge case | P0 | real (seeded) |
| AE-31 | A draft email | No count in production (drafts can't be previewed) | edge case | P1 | blocked: `automatic_email_preview` (automatic-emails.md) |
| AE-32 | Send only to one tier (e.g. Sustainers) | No tier condition exists; the workaround is a tag per tier | edge case | P1 | blocked: tier condition (not specced) |
| AE-33 | Renewal reminder: "11 months after joining", two emails (Paid online tag, Paid cash tag) | Works for the first year only (known workaround until a "before renewal" rule) | edge case | P1 | real |
| AE-34 | View members with this tag | Opens People filtered to that tag | happy path | P2 | demo + real |

### Story: As an admin, I want to send a legally required notice (AGM) to unsubscribed members too so that SDC meets its bylaws.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-40 | Tick Also send to unsubscribed; publish | Unsubscribed members appear in Outbox and receive it | happy path | P0 | real |
| AE-41 | Same, with a bounced address | Bounced addresses never get it (can't happen today: no bounce detection) | edge case | P2 | real |
| AE-42 | Untick it | Unsubscribed people drop out of upcoming sends | edge case | P1 | real |
| AE-43 | Help text says it's only for legally required notices | Visible next to the box | happy path | P1 | demo + real |

### Story: As an admin, I want to split an email by a tag so that one group gets a different version.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-50 | Split by $1,000+ | A draft copy opens with Must have $1,000+; the original is unchanged until the copy publishes | happy path | P0 | real (migration `split_automatic_email`) |
| AE-51 | Publish the copy | Toast says the original no longer goes to people with the tag; nobody gets both | happy path | P0 | real |
| AE-52 | `finish_split` fails after publish (go offline at the right moment) | "Could get both emails" notice with Try again; after a reload the notice is still there | failure mode | P1 | real |
| AE-53 | Split an email with unsaved edits | Waits for the save first | edge case | P2 | real |
| AE-54 | Trash the original before publishing the copy | Plain "published" toast; nothing excluded | edge case | P2 | real |

### Story: As an admin, I want autosave I can trust so that I never lose writing.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-60 | Go offline, type | "Not saved / Retry"; back online, Retry saves | failure mode | P0 | real |
| AE-61 | Type, then press Back immediately | Pending save sent at once; if it fails the list goes back to the last saved version with "Your latest changes didn't save." | failure mode | P1 | real |
| AE-62 | Leave while the last save failed | "Leave without saving?" asks; it doesn't ask while a save is only in flight | edge case | P1 | real |
| AE-63 | Close the tab within a second of typing | Known: the last 0.7 s may be lost | edge case | P2 | real |
| AE-64 | Two admins edit the same email | Last save wins (no conflict warning); nothing crashes | edge case | P1 | real |
| AE-65 | Two tabs, same email | Same as AE-64 | edge case | P2 | real |
| AE-66 | Session expires mid-edit | Save fails visibly; text stays on screen | failure mode | P0 | real |
| AE-67 | Discard a new email while its first save is in flight | Known: may leave an empty "Untitled" draft | edge case | P2 | real |

### Story: As an admin, I want to duplicate and delete emails so that I can reuse and clean up.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| AE-70 | Duplicate | Copy opens as a draft | happy path | P1 | demo + real |
| AE-71 | Move a published email to trash; Undo within 5 s | Comes back published; its sends untouched | happy path | P0 | demo + real |
| AE-72 | Move to trash and wait | Gone; its queued sends cancelled for good | happy path | P0 | real |
| AE-73 | Trash, then close the tab within 5 s | Still trashed (sent with keepalive) | failure mode | P1 | real |
| AE-74 | Trash offline | Email comes back with a banner and Try again | failure mode | P1 | real |
| AE-75 | No automatic emails yet | Empty state with New email | edge case | P1 | real |
| AE-76 | List fails to load (sdc-dev without migrations) | "Couldn't load automatic emails" with Try again | failure mode | P2 | real (sdc-dev) |
| AE-77 | Open `/admin/automatic-emails/<id>` | Redirects to `?email=<id>` | edge case | P2 | real |
| AE-78 | Keyboard only: create, write, set conditions, publish | All doable; editor toolbar reachable; focus visible | accessibility | P1 | demo + real |
| AE-79 | 360 px: edit and publish | Editor and preview usable; no sideways scroll | mobile | P1 | demo + real |
| AE-80 | Email name of 200 characters, subject of 300 | List truncates; full text in the editor | edge case | P2 | demo + real |

---

## 6. Payments, tiers and PayPal (PAY)

Membership is annual: one payment a year, auto-renewing at 12 months, no refunds, and a cancel ends it at once (27 Nov decision). Use the PayPal sandbox for every real test until the live setup on Tuesday.

### Story: As an admin, I want to see what SDC raised so that I can report to the board and finance.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PAY-01 | Open Payments → Overview | Raised (after PayPal fees), Paying members and the Earned chart for the chosen period, each with its change | happy path | P0 | demo + real |
| PAY-02 | Switch period (month, year, custom); reload | Numbers change; period restored from the URL | happy path | P1 | demo + real |
| PAY-03 | Default period with annual billing | Not misleadingly empty in a month with no renewals (meeting: consider "this year") | edge case | P1 | real |
| PAY-04 | A sale whose PayPal fee hasn't arrived | Raised shows a dash: "PayPal hasn't sent the fee for N payments yet"; other periods unaffected | edge case | P1 | real |
| PAY-05 | PayPal sends the fee later (second webhook) | Dash should clear; today it stays for good | failure mode | P0 | blocked: fee back-fill (payments.md, Backend fixes 2) |
| PAY-06 | No payments at all | "No payments yet"; period and download hidden; Tiers tab still works | edge case | P0 | real |
| PAY-07 | Period with no payments | Empty-range state, not "No payments yet" | edge case | P1 | demo + real |
| PAY-08 | Any "a month", "monthly" or "next payment" copy on Payments (tier cards say "$X a month") | Reads per year (annual model); file each one | edge case | P0 | demo + real |
| PAY-09 | Earned by tier, Raised by signup link, Gifted memberships cards | Hidden in production | edge case | P1 | blocked: tier on each payment; signup link per person; gifted memberships (payments.md) |
| PAY-10 | "PayPal is behind" / "isn't set up" notices | Hidden in production | edge case | P2 | blocked: PayPal status (payments.md) |
| PAY-11 | 25,000 payments | Page still loads (known: totals computed in the browser; slows past ~20,000) | edge case | P2 | real (seeded) |
| PAY-12 | 360 px: Overview and chart | Chart readable or scrolls inside its card; numbers don't overlap | mobile | P1 | demo + real |
| PAY-13 | Payments data fails to load | "Couldn't load payments" with Try again | failure mode | P1 | real |

### Story: As an admin, I want to find and fix individual payments so that every dollar is linked to a person.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PAY-20 | Transactions: search a name, filter Type and Status, page; reload | View restored; Download spreadsheet holds the filtered rows with real PayPal IDs and opens in Excel | happy path | P0 | demo + real |
| PAY-21 | Open a payment | Sheet: paid, PayPal fee, earned, person link (opens People), PayPal ID | happy path | P1 | demo + real |
| PAY-22 | Payment from an email that isn't on file (unmatched) | Shows as not linked to a person; "No email from PayPal" (payer email not stored yet) | edge case | P0 | real |
| PAY-23 | Match an unmatched payment to a member | "Matched $25 to {name}"; counted as matched; no Undo in production | happy path | P0 | real |
| PAY-24 | Two admins match the same payment | Second sees "Couldn't match the payment. Your changes are still here" and the page refreshes | edge case | P1 | real |
| PAY-25 | Match to someone who stopped being a member meanwhile | "{name} isn't a member any more" | edge case | P1 | real |
| PAY-26 | A deleted person's payment | Reads "Deleted person": no link, no email, counted as matched, no Match, same in the spreadsheet | edge case | P0 | blocked: `delete_people` (today the person still loads by name) |
| PAY-27 | Refund or chargeback row | Shows as money back and nets out of Raised; exports as negative numbers | edge case | P1 | real (sandbox) |
| PAY-28 | Declined filter | Hidden in production | edge case | P2 | blocked: declined cards as rows (payments.md) |
| PAY-29 | Unmatched copy | Separates "not linked to a person" from "no tier" (meeting decision) | edge case | P0 | demo + real |
| PAY-30 | Session expired, then Match | Signed-out note; nothing matched | failure mode | P1 | real |

### Story: As an admin, I want to manage membership tiers so that the join page offers the right options.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PAY-40 | Tiers tab: add a tier with name and price | Appears in the list and on the join page | happy path | P0 | demo + real |
| PAY-41 | Add a tier with an existing name | Error on the Name field | edge case | P1 | real |
| PAY-42 | Price typed as "$25", "25", "25.00", "$25.00", "1,000" | All accepted (meeting decision) | edge case | P0 | demo + real |
| PAY-43 | Reorder by drag and by keyboard; reload | Order kept; a failed save shows "Couldn't save the changes" and reloads the saved order | happy path | P0 | demo + real |
| PAY-44 | Delete a tier people are on | Gone from the join page; existing members keep it; no Undo or Restore in production | happy path | P0 | real |
| PAY-45 | Two admins: A deletes a tier B is editing; B saves | "Someone deleted {tier} while you were editing" | edge case | P1 | real |
| PAY-46 | "N paying" per tier | Shows only for a range that runs to today | edge case | P2 | real |
| PAY-47 | Tier name 120 characters | Card wraps; name field error if over the limit | edge case | P2 | demo + real |
| PAY-48 | Each tier maps to its own yearly PayPal Plan | Paying for tier X creates a subscription on X's Plan, billed every 12 months | happy path | P0 | blocked: one PayPal Plan per tier (meeting, PayPal setup Tuesday) |

### Story: As an admin, I want PayPal events to land correctly so that the numbers match PayPal.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| PAY-60 | Sandbox: subscribe a test buyer | Subscription active; payment shows on Payments and the person's Payments tab; Paying members +1 | happy path | P0 | real (sandbox) |
| PAY-61 | Webhook arrives minutes late, or the sale arrives before the subscription | Payment still lands and links once both have arrived; no duplicate | failure mode | P0 | real (sandbox) |
| PAY-62 | PayPal resends the same event | Stored once | edge case | P0 | real (sandbox) |
| PAY-63 | Webhook with a bad signature | Refused; nothing stored | permissions | P0 | real |
| PAY-64 | Declined card on renewal | Subscription shows a payment problem; known: no row, no bell item yet | failure mode | P1 | blocked: declined rows and payment notifications (notifications.md) |
| PAY-65 | Buyer cancels in PayPal | Subscription cancelled; Paying members drops | edge case | P1 | real (sandbox) |
| PAY-66 | Non-CAD payment | Left out of the page and logged | edge case | P2 | real |
| PAY-67 | Sandbox rows in the production database | Must never happen: no environment column, so they would count as money. Check before go-live | failure mode | P0 | real (prod) |
| PAY-68 | Membership end date for a PayPal member | `ends_at` = join date + 12 months, moved on at each renewal | happy path | P0 | blocked: annual end dates (meeting "Annual model") |

---

## 7. Signup links (SL)

### Story: As an admin, I want a link and QR code per event so that I know which events bring members.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SL-01 | Create a link named "Ride for Refuge 2026" | Dialog shows the URL (`<this site>/join?source=ride-for-refuge-2026`, or SDC's join address once `NEXT_PUBLIC_JOIN_URL` is set) and a QR code; Copy link works | happy path | P0 | demo + real |
| SL-02 | Create a second link with the same name | Slug gets `-2`; both listed | edge case | P1 | real |
| SL-03 | Name with accents, emoji, only symbols, 500+ characters | Slug readable (or `link`); over 500 is a field error | edge case | P2 | real |
| SL-04 | Empty name | Field error; Create explains why it's disabled | edge case | P1 | demo + real |
| SL-05 | `?create=1` | Opens the create dialog; closing removes the parameter | happy path | P2 | demo + real |
| SL-06 | Export CSV | Name, link, clicks, joins; opens in Excel | happy path | P1 | demo + real |
| SL-07 | Try to delete a link | No delete (by design; the dialog says so) | edge case | P2 | demo + real |
| SL-08 | Scan the QR code with a phone | Opens the join page with the source | happy path | P0 | real |
| SL-09 | QR fails to draw | "Couldn't draw the QR code." with Try again | failure mode | P2 | demo |
| SL-10 | Open the link in a private window | Clicks +1; reloading adds another click (by design) | happy path | P0 | real |
| SL-11 | Finish the join through the link | Joins +1, once per visit | happy path | P0 | blocked: join flow (join.md: steps are placeholders) |
| SL-12 | No links yet | Empty state with Create | edge case | P1 | real |
| SL-13 | Raised column | Hidden in production | edge case | P2 | blocked: Raised column (signup-links.md) |
| SL-14 | 360 px and keyboard only: create, copy, close | Dialog fits; QR visible; focus returns to Create | mobile | P1 | demo + real |

---

## 8. Community survey, admin side (CS)

### Story: As an admin, I want to edit the survey questions so that we can ask better questions over time.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CS-20 | Questions tab: edit a prompt, add a choice, add a question | Draft autosaves; reload keeps it | happy path | P0 | demo + real |
| CS-21 | Each question type: single choice, multiple choice, ranking, short text, long text, with and without Other | Each can be added and previewed | happy path | P1 | demo + real |
| CS-22 | Publish | Version number goes up by one | happy path | P0 | demo + real |
| CS-23 | Publish with no changes, or with no questions | Refused with a reason | edge case | P1 | real |
| CS-24 | Change the type of a published question | Refused, or it becomes a new question (answers don't mix across types) | edge case | P1 | real |
| CS-25 | Discard draft | Back to the latest version | happy path | P1 | real |
| CS-26 | Limits: 1 choice, 51 choices, duplicate choice labels, 501-character prompt, 101 questions | Each refused with a clear message | edge case | P2 | real |
| CS-27 | Two admins edit the draft at once and both publish | One version per publish; no lost question types; last save wins in the draft | edge case | P1 | real |
| CS-28 | Go offline while editing | Save failure shown; text kept | failure mode | P0 | real |

### Story: As an admin, I want to see answers, sends and responses by version so that I can compare over time.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CS-40 | Responses tab after someone finishes | Their response appears, newest first; finished vs started is clear | happy path | P0 | demo + real |
| CS-41 | Answers tab, version filter on 1 then 2 | Each version's questions; retired choices marked | happy path | P1 | demo + real |
| CS-42 | Sends tab | Sent, opened, started, finished counts and rates; nth (1st, 2nd send) breakdown | happy path | P1 | demo + real |
| CS-43 | Fewer than 5 people | Rates and averages hidden (MIN_GROUP); counts shown; never NaN or a fake 0 | edge case | P1 | real |
| CS-44 | Filters: Tags (two tags), Joined, Membership, Interests | Known: real page applies only period, version and the first tag; check nothing claims otherwise | edge case | P1 | real |
| CS-45 | Download spreadsheet on each tab | File with the open tab's data and filters | happy path | P1 | demo + real |
| CS-46 | One tab's data fails | Only that tab shows its error with Try again | failure mode | P2 | real |
| CS-47 | Version 1 holds the old intake form answers | Intake submissions appear as version 1 responses | happy path | P1 | real |
| CS-48 | 360 px: each tab | Charts and tables readable; no sideways page scroll | mobile | P1 | demo + real |

### Story: As an admin, I want to send the survey by automatic email so that each person gets their own link.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CS-60 | Add the Community survey link chip to an automatic email (e.g. 3 months after joining); run the daily run | Each email has "Take the community survey" linking to `/survey/<token>`, a different token per person | happy path | P0 | real (staging) |
| CS-61 | Publish version 3 after the invite was sent with version 2 | That person still sees version 2 | edge case | P0 | real |
| CS-62 | Invite creation fails during the run | That send waits for the next run; never goes without its link | failure mode | P1 | real (staging) |

### Story (New: verify after today's merge): As an admin, I want a response panel so that I can read one person's answers in context.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CS-70 | Click a response | Panel shows the person, version, each answer and skipped questions; URL holds the open response | happy path | P0 | demo + real |
| CS-71 | Other text, ranking and long text answers | Shown in full, wrapped | edge case | P1 | demo + real |
| CS-72 | Person deleted, or an intake response with no person | Panel still opens; no broken link to People | edge case | P1 | real |
| CS-73 | Keyboard and 360 px | Opens and closes with keyboard; Escape closes; fits at 360 px | accessibility | P1 | demo + real |

---

## 9. Member-facing pages (SV, REF, FTR, CXL, JOIN)

Members never sign in. Each page is opened from a personal link in an email.

### Story: As a member, I want to answer the survey from my email link so that SDC hears from me.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SV-01 | Open `/survey/<token>`, answer, finish | Greeted by first name; each answer saves as you go; thanks page at the end | happy path | P0 | real |
| SV-02 | Close halfway, reopen the link | Resumes with saved answers | happy path | P0 | real |
| SV-03 | Finish with a required question empty | Told which question needs an answer | edge case | P1 | real |
| SV-04 | Pick Other with no text; type 301 characters in Other; 2,001 in long text | Clear errors; nothing lost | edge case | P1 | real |
| SV-05 | Open after finishing | Thanks page, not the form | edge case | P1 | real |
| SV-06 | Link over 60 days old, or the person is no longer a member | "Closed" page; their answers kept | edge case | P1 | real |
| SV-07 | Made-up token | "This link doesn't work" | permissions | P0 | real |
| SV-08 | Go offline mid-survey | Answer not lost; the page says it didn't save and retries | failure mode | P0 | real |
| SV-09 | 360 px and keyboard only, including ranking | Every type usable on a phone and by keyboard (ranking has a non-drag way) | mobile | P0 | real |
| SV-10 | Page never shows the person's email | Only first name | permissions | P1 | real |

### Story: As a member, I want to refer a friend from my email footer so that they hear about SDC from me.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| REF-01 | `/refer/<token>`: friend's name and email, Email them for me | "Thanks for inviting {name}"; friend gets one email without the typed name | happy path | P0 | real |
| REF-02 | I'll send it myself | Copy link works; link goes to the join flow with the referral | happy path | P1 | real |
| REF-03 | Refer your own email | Field error | edge case | P1 | real |
| REF-04 | Name with `<`, `/`, `@`, or over 80 characters | Field error | edge case | P1 | real |
| REF-05 | Refer someone who is already a member, or unsubscribed | Same "Thanks" answer; nothing revealed; no email sent | permissions | P0 | real |
| REF-06 | Eleventh new referral in 24 hours | Limit message | edge case | P2 | real |
| REF-07 | Two members refer the same friend | Friend gets only one email ever | edge case | P1 | real |
| REF-08 | Unknown token, or a token of someone no longer a member | "This link doesn't work" | permissions | P0 | real |
| REF-09 | Friend joins through the link | Referrer credited (Activity "Referred X"); bell "joined from X's referral"; referral thank-you email queued | happy path | P0 | blocked: join flow (join.md) |
| REF-10 | 360 px and keyboard only | Fits; form usable | mobile | P1 | real |

### Story (New: verify after today's merge): As a member, I want unsubscribe, cancel and refer links in every email footer so that I can manage my membership.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| FTR-01 | Receive any automatic email | Footer has Unsubscribe, Cancel membership and Refer a friend, each with my personal token | happy path | P0 | real (staging) |
| FTR-02 | Click Unsubscribe | Unsubscribe page opens without sign-in. Today `/unsubscribe/<token>` has no page on the launch branch, so every sent email's link is broken: a launch blocker if still true | happy path | P0 | real |
| FTR-03 | Unsubscribe with a reason | "You're unsubscribed from emails. Your {tier} membership is still active."; Resubscribe is the main button; no "Sounds good" | happy path | P0 | real |
| FTR-04 | Resubscribe | Subscribed again; People shows it | happy path | P1 | real |
| FTR-05 | Email scanner opens the link (just open, don't click) | Opening changes nothing | edge case | P0 | real |
| FTR-06 | Gmail's own Unsubscribe button (List-Unsubscribe header) | Unsubscribes or opens the page | edge case | P1 | real |
| FTR-07 | Settings: edit the footer and try to delete a link | Can't remove or double the unsubscribe and cancel links (and refer, once merged) | edge case | P0 | demo + real |
| FTR-08 | Refer link text edited in Settings | Sent emails use the new words | edge case | P2 | real |

### Story: As a member, I want to cancel my membership from the footer so that I stop paying.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CXL-01 | Click Cancel membership in an email | Opens the cancel flow without sign-in | happy path | P0 | blocked: cancel page and `cancel_membership` (unsubscribe.md; footer's `SENT_LINKS` sends unsubscribe only) |
| CXL-02 | Walk the flow on the design route | Three reasons; no pause option or "Pause instead?"; "too expensive" offers a lower tier, not pause | happy path | P0 | demo (`/design/cancel-membership`) |
| CXL-03 | Confirm cancellation | Copy says it ends now (no "end of the month", no "until …") and has no refund line | happy path | P0 | demo |
| CXL-04 | After a real cancel | PayPal stops; no renewal; People shows Cancelled at once; history kept; bell "cancelled their membership" | happy path | P0 | blocked: cancel flow + `cancels` notification |
| CXL-05 | Cancel twice (double click, two tabs) | One cancellation; second shows it's already cancelled | edge case | P1 | blocked: cancel flow |

### Story: As a cash or e-transfer member (or someone who cancelled), I want to join online so that I can pay by card.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| JOIN-01 | `/join?source=…` → Details → Payment → Thank you | Today: placeholder steps that only count the click and join. Full flow blocked | happy path | P0 | blocked: join flow (join.md) |
| JOIN-02 | Join with an email already on file (cash member) | No "already a member" dead end; payment attached to the existing person; no second person | edge case | P0 | blocked: join accepts existing emails (meeting decision 4) |
| JOIN-03 | Current member renews early online | End date extended, not a second membership | edge case | P1 | blocked: join accepts existing emails |
| JOIN-04 | Rejoin after cancelling | New 12 months from today; history from before is kept | edge case | P1 | blocked: join flow |
| JOIN-05 | PayPal payment cancelled or declined | Back to the Payment step with details kept | failure mode | P0 | blocked: join flow |
| JOIN-06 | Tier copy on the join page | Prices per year; no refund wording | edge case | P0 | blocked: join flow |

---

## 10. Admins (ADM)

### Story: As an admin, I want to add and remove admins so that the right staff have access.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| ADM-01 | Invite any email (not only @waterlooregion.org) | Added; sign-in link emailed; shows as not signed in yet | happy path | P0 | demo + real |
| ADM-02 | Invite someone already an admin | "Already an admin" on the email field | edge case | P1 | real |
| ADM-03 | The invitee signs in | Shows as Active | happy path | P0 | real |
| ADM-04 | Resend invite for someone who hasn't signed in | New link arrives; button busy while sending; failure says so | happy path | P1 | real |
| ADM-05 | Invite email fails to send | Admin is added; toast says the email failed; Resend invite (or remove and re-add) fixes it | failure mode | P1 | real |
| ADM-06 | Remove another admin | Gone from the list; they lose access at once (AUTH-07); a failure puts them back with a toast | happy path | P0 | real |
| ADM-07 | Leave (remove yourself) | Signed out; lands on `/goodbye` | happy path | P0 | real |
| ADM-08 | The only admin | Leave stays visible, disabled: "You're the only admin. Add another admin before you leave." | permissions | P0 | demo + real |
| ADM-09 | Two admins remove each other at the same moment | At least one admin always remains | edge case | P0 | real |
| ADM-10 | Admin's email has a long name or 60+ characters | Row wraps or truncates with the full address on hover | edge case | P2 | demo + real |
| ADM-11 | 360 px and keyboard only | Invite, Resend, Remove reachable; confirm dialog focused on itself | mobile | P1 | demo + real |

---

## 11. Settings (SET)

### Story: As an admin, I want to change my name and the shared email footer so that emails look right.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SET-01 | Change your name; Save; reload | Saved; sidebar shows it | happy path | P0 | demo + real |
| SET-02 | One-word name; "Mary Ann Cruz"; 101 characters | One word allowed; three words split at the first space (known); too long is a field error | edge case | P2 | real |
| SET-03 | Your email | Read-only | permissions | P1 | demo + real |
| SET-10 | Edit the footer (bold, link); Save; reload | Saved for all of SDC; next sent email uses it (OUT-67) | happy path | P0 | demo + real |
| SET-11 | Save name and footer, footer save fails (offline) | Name saved, footer stays in the draft with "We couldn't save the footer. Try again." | failure mode | P1 | real |
| SET-12 | Two admins edit the footer | Last save wins | edge case | P2 | real |
| SET-13 | Footer can't load | Error screen with Try again; never a default footer that could overwrite the real one | failure mode | P1 | real |
| SET-14 | Theme switch | Applies at once; remembered on this browser | happy path | P2 | demo + real |

### Story: As an admin, I want to delete my account so that I can leave cleanly.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SET-20 | Delete account (with another admin present) | Signed out; lands on `/goodbye` | happy path | P1 | real |
| SET-21 | Delete account as the only admin | Disabled with the reason | permissions | P0 | demo + real |

### Story: As an admin, I want email alerts so that I (or a board member) hear about joins and leaves by email.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| SET-30 | Email alerts section | Hidden in production; SDC expects it (tell them Monday if it won't land) | happy path | P0 | blocked: email alerts (settings-admins.md, notifications.md) |
| SET-31 | Add a board member's address (not an admin) to Join alerts | Accepted; they get the 10:30 digest | happy path | P0 | blocked: email alerts |
| SET-32 | Reply-to address, Community photo, Support row | Hidden in production | edge case | P2 | blocked: reply-to, Community Photos (settings-admins.md) |

---

## 12. Notifications bell (NOT)

Wired types today: joins, referral joins, unsubscribes, emails waiting for review, missed send day, couldn't send. Payment types, cancels and tier changes have nothing that creates them yet.

### Story: As an admin, I want the bell to tell me what needs me so that I don't have to check every page.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| NOT-01 | Add a person with join emails on; open the bell | "{name} joined"; badge counts new items | happy path | P0 | real (migration `admin_notifications`) |
| NOT-02 | Someone unsubscribes from an email link | "{name} unsubscribed from emails" (not for imports) | happy path | P1 | real |
| NOT-03 | After a daily run with sends waiting | "N emails are waiting for your review"; missed send day and couldn't send also appear when true | happy path | P0 | real (staging) |
| NOT-04 | Check off an item; Undo | Marked done; Undo brings it back | happy path | P1 | demo + real |
| NOT-05 | Check off offline | Row goes back with a toast | failure mode | P1 | real |
| NOT-06 | Bell can't load (sdc-dev) | No badge; panel says it couldn't load; the page is unaffected | failure mode | P1 | real (sdc-dev) |
| NOT-07 | 200 notifications | Panel pages smoothly, newest first | edge case | P2 | real (seeded) |
| NOT-08 | No notifications | Calm empty state | edge case | P1 | demo + real |
| NOT-09 | Payment, cancel and tier-change notifications | Never appear in production yet | edge case | P1 | blocked: `notifyAdmins` callers (notifications.md) |
| NOT-10 | Click a person's name in a notification | People opens with their panel (`?q=…&person=<id>`) | happy path | P0 | demo + real |
| NOT-11 | Click "couldn't send" while already on Outbox | Switches to the Couldn't send tab | edge case | P1 | demo + real |
| NOT-12 | Click an unmatched-payment notification | Payments → Transactions opens that payment | edge case | P1 | demo |
| NOT-13 | Bell's settings link | Opens Settings (today it points at `#alerts`, which doesn't exist in production, so it opens at the top) | edge case | P2 | real |
| NOT-14 | Keyboard: open the bell, move through items, check one off, Escape | All doable; focus returns to the bell | accessibility | P1 | demo + real |
| NOT-15 | 360 px: open the bell | Panel fits the screen; close is reachable | mobile | P1 | demo + real |

### Story (New: verify after today's merge): As an admin, I want to filter notifications so that I see only what I care about.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| NOT-20 | Pick a filter (e.g. only Outbox, only people) | List and badge follow the filter; the filter is labelled in words | happy path | P0 | demo + real |
| NOT-21 | Filter to a type with nothing in it | "Nothing here" for the filter, with a way to clear it (not the all-empty state) | edge case | P1 | demo + real |
| NOT-22 | Reload, or open another page | Filter kept as designed | edge case | P2 | demo + real |

---

## 13. Search palette, Ctrl K (CK)

### Story: As an admin, I want to jump anywhere by typing so that I save clicks.

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| CK-01 | Ctrl K (Cmd K on Mac), type a person's name, Enter | Their People panel opens (`/admin/people?person=<id>`) | happy path | P0 | demo + real |
| CK-02 | Search a page name, a setting, an automatic email | Each opens the right place | happy path | P1 | demo + real |
| CK-03 | Settings rows hidden in production (alerts, reply-to, support) | Not listed, or they open Settings without confusion | edge case | P2 | real |
| CK-04 | Recents | Last 5 opened; a deleted person drops out | edge case | P2 | real |
| CK-05 | 5,000 people | Results appear quickly | edge case | P1 | real (seeded) |
| CK-06 | Search fails (offline) | Pages still searchable; people part says it couldn't load | failure mode | P2 | real |
| CK-07 | Keyboard and screen reader | Arrows move, Enter opens, Escape closes; results announced | accessibility | P1 | demo + real |
| CK-08 | 360 px: open from the header button | Palette fits; on-screen keyboard doesn't hide results | mobile | P2 | demo + real |

---

## 14. Across the whole portal (X)

| ID | Steps | Expected | Type | P | Where |
|---|---|---|---|---|---|
| X-01 | On each page with saves, go offline and save | Every page says the save failed and keeps your input; nothing shows as saved that wasn't | failure mode | P0 | real |
| X-02 | Slow 3G: load each page | Skeletons, then content; no layout jumps that move buttons under the cursor | failure mode | P1 | real |
| X-03 | Session expires on each page, then act | Sign-in prompt or signed-out note; no silent failure | failure mode | P0 | real |
| X-04 | Two admins in different sections at once | No interference; each sees the other's changes after reload | edge case | P1 | real |
| X-05 | Deploy happens while a page is open, then act | Action works or asks to reload; no blank screen | failure mode | P2 | real |
| X-10 | Every page, keyboard only | Every action reachable, visible focus ring, no traps, Escape closes overlays | accessibility | P0 | demo + real |
| X-11 | Screen reader (NVDA or VoiceOver) on People, Outbox, Automatic emails | Controls named; icon buttons have labels; toasts announced | accessibility | P1 | demo |
| X-12 | Text fields: click vs Tab in | Click shows the darker border; Tab shows the focus ring | accessibility | P2 | demo |
| X-13 | Status shown by colour (tags, statuses, errors) | Always with text or an icon too | accessibility | P1 | demo |
| X-14 | Disabled buttons | Each has a tooltip saying why | accessibility | P1 | demo + real |
| X-15 | Browser zoom 200% | No content lost; no overlap | accessibility | P2 | demo |
| X-20 | Run `pnpm check` on the handoff commit | Typecheck, lint and axe pass | accessibility | P0 | real |
| X-30 | 360 px: every page, including member pages | No sideways scroll; tap targets at least 24 px; dialogs fit | mobile | P0 | demo + real |
| X-31 | Real phone (iOS Safari and Android Chrome): People, Outbox, bell | Scrolls, dialogs close, keyboard doesn't cover Save | mobile | P1 | real |
| X-40 | Dates near midnight Toronto time, and across the DST change | "Today" and send days follow Toronto, not the device clock | edge case | P1 | real |
| X-41 | Every place that says "member" or "Nexus" | Uses people/person and "Potluck" | edge case | P2 | demo + real |
| X-42 | Copy check: no "monthly", "per month", "end of the month", "pause" or "refund" anywhere | All gone (annual, immediate cancel, no refunds) | edge case | P0 | demo + real |
| X-43 | Demo: add a person on People, then open Payments | Known: demo doesn't carry changes between pages | edge case | P2 | demo |

---

## Known gaps not to file as bugs

These are known, written up in `docs/backend/launch-gaps/`, and hidden in production or listed for the backend engineer. Test that they're hidden; don't file them.

**People**
- Delete only removes the membership today: notes, tags and activity stay until `delete_people` lands (launch blocker, already tracked).
- No admin Cancel membership, Edit person, Record payment, Intake tab or filters, Last emailed column, email bodies in Activity, tag drag order, gifted memberships.
- No Undo for delete, unsubscribe, tag delete or import (plain toast).
- "Mary Ann" saves as first "Mary", last "Ann Smith".
- Bounced addresses count as subscribed. Only the latest note shows. The note tooltip shows who wrote it first.
- Lifetime contribution loads every payment; slow past tens of thousands.

**Outbox**
- No Resend; Gmail can't detect bounces, so nothing is ever "bounced" (bounces arrive in the sdcentre inbox).
- No conflict merge view, field validation, rate limits or stale-data warning; an edit on a changed send reads "already changed".
- Undo is browser-only; a change held at 10:30 can miss the run.
- Subject formatting is dropped on save.

**Automatic emails**
- Drafts show no "N members will get this"; no missed count on republish; no Send test; no images or attachments; no tier condition (use tags); no "before renewal" rule (use "11 months after joining").
- Last 0.7 s of typing can be lost on tab close.

**Payments**
- PayPal fee is never back-filled (dash stays), declined cards aren't rows, no payer email, no tier on payments (Earned by tier, Tier column and filter hidden), no Raised by signup link, no gifted memberships, no Undo after Match or tier delete, no Restore or Edit on deleted tiers, no PayPal status notices.
- A `pending` PayPal subscription isn't cancelled when its person is deleted (tracked as a backend fix).
- Refund and chargeback fees aren't recorded.

**Members and email**
- The join steps are placeholders; existing emails, rejoining and early renewal aren't handled yet.
- No cancel-membership page; the footer sends only the unsubscribe link until the refer link (#95) and cancel page land.
- Survey filters beyond period, version and first tag are ignored on the real page; "opened" is inflated by email scanners.

**Settings, notifications**
- Email alerts, reply-to, Community photo and support row are hidden (alerts are client-expected: escalate, don't file).
- Payment, cancel and tier-change notifications never appear.
- The bell's settings link opens Settings at the top.

**Not a known gap, file it:** anything in the list above that shows in production when it should be hidden, any save that claims success after failing, any `NaN` or fake 0, any page that blanks because one part failed, and the missing `/unsubscribe/<token>` page (FTR-02) if it's still missing after today's merge.
