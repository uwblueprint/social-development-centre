# Notifications: states review (27 Nov)

Every choice in the notifications lab (the "Notifications lab" pill, bottom right on any admin page with demo data), checked against `docs/design/state-lab.md`. Panel: `src/features/notifications/NotificationsPanel.tsx`. Lab: `src/app/admin/_components/notifications/lab.ts`.

## In the list (data)

| State | What was wrong | Fix |
|---|---|---|
| Mix of new and seen | Fine | None |
| Never opened (everything new) | Fine. Every row has the dot until the panel closes | None |
| Nothing new | Switching to it from another choice kept the old red count for up to a minute: the count only reloads once a minute | A new source resets the count and loads it straight away (lab only; production never swaps sources) |
| All caught up (empty) | Fine | None |
| One of each type | Showed "Dana Wright's $25 payment was refunded". SDC never refunds, so that row can't happen | Removed; the refunds type shows as a reversal (chargeback) only |
| 1 email vs 3 emails | Fine: plurals, $1 and $1,234.50 | None |
| Very long names and titles | Fine in the list. Toasts repeat the whole title, so they wrap to several lines | Kept: the toast names the thing (rule 24) |
| 99+ new on the bell | The badge could take up to a minute to appear after switching (same count throttle) | Same fix as Nothing new |
| Many pages | The lab note said a filter with no match loads every page; it stops after 5 and offers Load older | Note corrected |
| Closed by the daily run | Fine. The open panel keeps the row until it reloads, as the note says | None |

## Network (faults)

| State | What was wrong | Fix |
|---|---|---|
| Slow network | 5 seconds of skeleton and nothing else. No "Still loading" line (rule 4a) | After 4 seconds the skeleton adds "Still loading. This is taking longer than usual." (also the hidden status). The lab's slow is now 10 seconds, like the State lab's Slow loading, so the line is visible |
| Bell count fails | Not in the lab, though the backend doc names it (no badge) | New fault. The bell shows no count; opening the panel still works |
| List fails to load | Plain muted text "Notifications couldn't load. Check your connection, then try again." and a Try again with no icon. Not the shared failed-list look (rule 11) | Kit `EmptyState` with `CircleAlert` in a `role="alert"` wrapper: "Couldn't load notifications", "Check your connection and try again." (the Outbox's words), outline Try again with `RotateCw`. The header stays usable |
| Older ones fail to load | "Older notifications couldn't load." in muted grey, a full stop, Try again with no icon | Danger line with `CircleAlert`: "Couldn't load older notifications", then outline Try again with `RotateCw`, at the end of the list |
| Mark as done fails | Toast "Couldn't mark "…" as done. Try again." told people to try again but gave no button, wasn't marked as a failure, and had a full stop | Danger toast "Couldn't mark "…" as done" with a Try again action that checks the row off again |
| Undo fails | Toast "Couldn't undo "…". Try again." gave no way to try again (the row is already gone) and didn't say where things stand (rule 25) | Danger toast "Couldn't undo. "…" is still marked as done" with Try again, which runs the Undo again |

## Other parts

| Part | Finding | Fix |
|---|---|---|
| Page filter (staged checklist) | Works: ticks stage, Apply applies, Cancel and Escape drop. Filtered to nothing shows "No notifications match your filter" with Clear filters, separate from the "all caught up" empty | None |
| Mark as done | Row fades, stays faded until the save lands, then leaves with the Undo toast. A failed save only says it failed | Failure toast now has Try again (above) |
| Undo | Puts the row back where it was | Failure toast fixed (above) |
| Paging and Load older | Next page loads as the end scrolls into view; after 5 hidden pages in a row it waits for Load older | None |
| Badge | 1 to 99, then 99+; the bell's label says the number | Count reloads when the lab swaps data (above) |
| New vs seen | Dot on the left edge, "New." for screen readers | None |
| Settings link | Closes the panel and goes to Settings' email alerts | None |

## Copy to confirm

- "Couldn't load notifications" and "Check your connection and try again." (list failed; the second line is the Outbox's).
- "Couldn't load older notifications".
- "Couldn't mark "{title}" as done" (toast, with Try again).
- "Couldn't undo. "{title}" is still marked as done" (toast, with Try again).
- "Still loading. This is taking longer than usual." is the shared string from the State lab rules.
