# Input

A single-line text field with a built-in invalid-state error icon.

## Use when / Don't use when
- Short, single-line text, numbers, emails, URLs, or passwords typed freely.
- Multi-line text — use `Textarea`.
- A date that also needs a calendar picker — use `DatePicker`.
- Picking from a fixed set of values — use `Select`.

## API
```tsx
import { Input } from "@/components/ui/Input";
```
- `appearance?: "default" | "quiet"`: `"quiet"` has no box at rest, for text edited in place such as a list of options (a form builder). Default `"default"`.
- Forwards all native `<input>` props and `ref`.
- `aria-invalid?: boolean | "true" | "false"` — shows a red error icon; pair with `Field`'s `error` prop rather than setting this by hand.
- Always wrap in `Field` — never render a bare `<input>` in `src/app/**`.

## Example
```tsx
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";

<Field label="Email" error="Enter a valid email address">
  {(props) => <Input {...props} type="email" defaultValue="not-an-email" />}
</Field>
```

### Quiet
Use `appearance="quiet"` only where many short fields sit in a list and a box on each would be noise (answer options in an editor, often inside a `SortableList`). Everywhere else use the default: a box tells people the text can be edited.

- At rest it looks like plain text. Hover shows a bottom line; a click shows the darker active line; arriving by keyboard shows the kit focus ring.
- Invalid shows a danger bottom line and the error icon, never colour alone.
- It still needs a name: a `Field` label, or an `aria-label` when each row is plainly one item of a labelled list ("Option 1").

## Content rules
Placeholder shows an example value, never the label itself (e.g. "Ada Lovelace", not "Full name"). Errors from `Field` say what happened and how to fix it.

## Accessibility
The icon slot runs from the top to the bottom of the field, not a fixed 40px, so the error icon (and any trailing icon) stays centred when a page makes the field shorter.

Border color never carries the invalid state alone — an icon appears too, using reserved padding, not a layout jump. Focus ring meets 3:1 border contrast; disabled combines dashed border, muted text, and `not-allowed` cursor.
- Active versus focused is built in: a click or tap shows a darker 1px border with no ring, and arriving by keyboard (Tab) shows the focus ring. Don't style `:focus` yourself.

## Don't
1. Rendering a native `<input>` directly in app code — lint blocks it.
2. Using placeholder text as the only label.
3. Using `appearance="quiet"` for a standalone field: with no box at rest it doesn't look editable.
4. Setting `aria-invalid` without an `error` message via `Field`.
