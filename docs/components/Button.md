# Button

A clickable control for a single action, styled with six variants and three sizes.

## Use when / Don't use when
- Triggering an action: submit a form, open a `Dialog`, confirm a change.
- Navigating to another page — use a link, not `Button`.
- Toggling a persistent state — use `Switch` or `Toggle`.
- Picking one of several options — use `ToggleGroup`/`RadioGroup`.

## API
```tsx
import { Button } from "@/components/ui/Button";
```
- `$variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "danger-secondary" | "danger-outline"` — default `primary`. `danger-secondary` (light red fill, red label) is Delete as a secondary action in a bar or a view, with the Trash2 icon and the verb "Delete"; prefer it to an icon-only trash button. `danger-outline` is a destructive action that isn't the main one on the screen ("Move to trash" beside "Publish"); use `danger` when the destructive action is the point, e.g. the confirm button in an `AlertDialog`. There is no link-style variant (owner, 28 Sep): every action is a box. For a quiet in-content action ("Back", "Download template") use `ghost` or `secondary` at `$size="sm"`.
- `$size?: "sm" | "md" | "lg"` — default `md`.
- All native `<button>` props (`type`, `disabled`, `onClick`, …).
- Icon-only buttons need `aria-label` (hard rule #3); disabled buttons need `disabledReason` via `DisabledReason`.

- `CancelButton` — the dismiss button of a dialog or popover footer: secondary, "Cancel" by default. Wrap it in `DialogClose` / `AlertDialogCancel` / `PopoverClose` with `asChild`. The footer pins it to the far left.

## Example
```tsx
import { Button } from "@/components/ui/Button";
import { DisabledReason } from "@/components/ui/DisabledReason";

<DisabledReason reason="Add at least one volunteer before publishing.">
  <Button disabled>Publish</Button>
</DisabledReason>
```

## Content rules
Start with a verb: "Save changes", not "OK". Sentence case, no ALL CAPS, 1–4 words. `danger` variant names the destructive action: "Delete project", not "Confirm".

## Accessibility
Native `<button>`, keyboard-reachable and Space/Enter-activatable. Every variant clears 4.5:1 text contrast, including `:disabled` (reduced opacity, never color alone). Visible focus ring.

The `ghost` and `outline` variants keep their hover fill while the menu or popover they open is showing (`aria-haspopup` + `aria-expanded="true"`), so the open trigger reads as the active control. This is automatic for `DropdownMenuTrigger` and `PopoverTrigger` with `asChild`.

## Pressed and working
Every variant darkens one step past hover while it is pressed. A button with `aria-busy="true"` holds that tone until the action finishes or fails, and isn't dimmed even if it is also disabled; `SubmitButton` sets it for you. For a button with its own `onClick`, set `aria-busy` (and `disabled`) while the work runs.

## Don't
1. Rendering a native `<button>` in `src/app/**` — lint blocks it.
2. Using `disabled` without `DisabledReason`.
3. Giving every button `primary` — reserve it for the one main action per screen.
4. Icon-only button with no `aria-label`.
