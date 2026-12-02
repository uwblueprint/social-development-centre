# Unsubscribe (design)

The email flow, reached from footer link 1 in every SDC email. Open at `/design/unsubscribe`; `page.tsx` lists the query parameters for every state. Cancelling a membership is its own flow: [`/design/cancel-membership`](../cancel-membership/README.md).

The flow follows the [Unsub flow FigJam board](https://www.figma.com/board/jvbGjJ6Wb3CZIOjTB6x81Z/Unsub-flow). Copy is from [SDC Unsubscribe & Cancel Membership — Step Copy](https://claude.ai/artifact/9oi6VCBrW5R1xkz3uA9DzV) where it has the string; `copy.tsx` marks everything else "Not in doc". Always light, even on a dark-mode device: each flow's `layout.tsx` renders `LightOnly` (`parts.tsx`). This screen runs on demo data, with the State lab for every state the real page can be in. The real page is `/unsubscribe/<token>` (`src/app/unsubscribe/[token]`): the flow, the copy and `parts.tsx` now live in `src/features/unsubscribe/`, and this folder re-exports them. What is wired, what is hidden and what the backend still needs: `docs/backend/unsubscribe.md`.

## Screens

- **Unsubscribe from SDC emails** (footer link 1). "Mind telling us why you are unsubscribing?" over one bordered list of answers (one answer, optional): I get too many emails; The emails aren't relevant to me; I don't want to be involved with SDC anymore. "Unsubscribe" (primary) under it.
- **You're unsubscribed from emails** (`?screen=unsubscribed`): after "Unsubscribe", with or without an answer. The heading says what happened. Members also see what didn't change: "Your Sustainer membership is still active and renews on **April 15, 2027**." **Resubscribe** is the main button (a resubscribe returns to the first page with a toast). Members also get a quiet "Cancel membership" button (ghost) that opens the cancel-membership flow at "Before you go". Non-members see the heading and Resubscribe.
- Every screen after the first has a small grey back arrow top left (one screen back).
- The old "Sounds good" button and closing screen are gone (27 Nov meeting): the page already says nothing more is needed.

Whether the person is a member comes from their record (`demoMember.isMember` in `data.ts`), never the URL. The demo person is always a member; set it to `false` to preview a subscriber.

## Three patterns, shared with the cancel-membership flow

Both flows are built from `parts.tsx`:

1. **One template** (`Template`), in the frame of the sign-in and "Check your inbox" pages (`SignInParts.tsx` on `gaurav/sign-in-magic-link`): SDC logo centred at the top and one left-aligned 624px column, the green heading at `--text-xl` (the size these flows had before) with the line under it large and muted and the facts near-black. Unlike sign-in (Shallot): an emoji over the heading only once an offer is accepted (🎉 switched, 📭 unsubscribed instead; gone after an undo), with its space kept on every screen so the heading never moves, Waterloo Region's skyline along the bottom (as on sign-in), and the column starts at a fixed height instead of being centred, so the heading stays put between steps. Grey (`Note`) is only for small print. Between screens the heading's words change in place and everything under it slides 32px in from the side it came from (`order`), over `--duration-slow` with `--ease-out`; a first load doesn't move. This breaks `docs/design/motion.md` on purpose: confirm with the design-system owner before build. Steps change with `window.history.pushState`, so there is no server round trip. Confetti is the app's `celebrate()` (the intake form's burst), after the drawn check; it still honours reduced motion.
2. **A question is one bordered list of answers** (`Options`: kit `RadioGroup`, one answer, optional). Nothing opens under an answer: what follows it is the next page. Messages the page is about are body size (`Lead`).
3. **Results.** A change that moves the person on gets its own screen whose heading says what happened ("You're unsubscribed"). A saved setting that leaves them where they are gets a kit `Toast`. An undo is a muted question and a text button after a divider (`Template`'s `undo`).

Buttons: green primary (the kit's `--color-primary`) for the main action, red outline for cancelling, outline for the rest.

## Reused

| Piece | From | Used for |
| --- | --- | --- |
| `AuthScreen`, `AuthColumn`, `AuthHeading`, `AuthActions`, `LinkButton`, `SdcLogo` | `src/features/auth/AuthScreen.tsx` | The template, the green heading, the actions column |
| `--color-brand-heading`, `--color-brand-tint`, `public/brand/sdc-logo.png` | `src/components/ui/tokens.ts`, `public/brand/` | The green heading and the logo |
| `Button`, `Card`, `Checkbox`, `RadioGroup` + `RadioGroupOption`, `Separator`, `Toast` | `src/components/ui/` | Everything else |

## New here (`parts.tsx`)

Promote them to the kit if a third flow needs them.

| Piece | Why it's new |
| --- | --- |
| `Template`, `Column`, `Heading` | The shared template. `Heading` sizes the green heading to its width (a container query); it belongs in `AuthHeading`, for devs to move. |
| `Options` (with `OptionList`) | A centred question over one bordered list of radio answers. |
| `OfferCard` | A retention offer in a kit `Card`, full width, with its accept button. |
| `LightOnly` | Keeps member-facing pages light. For devs: set `data-theme="light"` on the server for these routes instead, so a dark device never sees one dark frame. |
| `ChoiceText`, `Lead` | Body-size answer labels and messages; the kit's labels are form-label size. |

Layout-only: `Stack`, `Question`, `Note`, and `Template`'s `footer` row (Keep membership left, the way forward right).

## Open with SDC

- Strings marked "Not in doc" in `copy.tsx`, and the survey's question and answers.
- "Only emails about my membership" sits beside the monthly summary as its own checkbox, so ticking both means both. If "only" should mean "nothing else", it would clear the monthly summary like "Unsubscribe" does.
