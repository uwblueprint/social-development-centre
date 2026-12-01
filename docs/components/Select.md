# Select

Pick one option from a list; renders as a plain dropdown for 5 or fewer options and an automatic searchable combobox above that.

## Use when / Don't use when
- Choosing exactly one value from a known, bounded list.
- More than ~15–20 options — consider a dedicated search/autocomplete page instead.
- Choosing among 2–4 always-visible options — `RadioGroup` or `ToggleGroup` read faster since every option is visible.

## API
```tsx
import { Select, type SelectOption } from "@/components/ui/Select";
```
- `options: SelectOption[]` — `{ value, label, disabled?, icon? }` (required). `icon` (a lucide icon) shows before the label in the list and in the field once chosen; it is decorative, so the label must still name the option. Give every option an icon or none.
- `value?`, `defaultValue?`, `onValueChange?`.
- `placeholder?: string`, `disabled?: boolean`, `required?: boolean`.
- `aria-invalid?`, `aria-describedby?`, `aria-label?`/`aria-labelledby?` — always wrap in `Field` instead of setting these by hand.
- Widths: the dropdown list is as wide as the field and never wider than the room on screen, so a long option is cut off with an ellipsis instead of stretching the list. The searchable list (more than 5 options) is the same: as wide as its trigger, with a maximum width of the space beside it.
- Disabled options render an "Unavailable" badge, never just greyed-out text.

## Example
```tsx
<Field label="Country" hint="Type to search the list">
  {(props) => (
    <Select {...props} options={countryOptions} defaultValue="us" placeholder="Select a country" />
  )}
</Field>
```

## Content rules
Placeholder names the action ("Select a country"), not an example value. Option labels: sentence case, no trailing punctuation. Mark unavailable options `disabled` rather than omitting them.

## Accessibility
Both variants expose full listbox/combobox ARIA and keyboard support (arrows, type-ahead, Enter, Esc) via Radix/cmdk. The two triggers share identical styling so switching variants is invisible to users. Invalid state pairs border color with an error icon.

## Review tool
The list is kept open while the comment tool is used on it (`keepOpenForBugBashPointer`, pointer-only because Radix's Select takes no other outside handler). It goes with the tool before launch.

## Don't
1. Hardcoding a native `<select>` — always use this component.
2. Hiding unavailable options instead of marking them `disabled`.
3. Setting `aria-*` props by hand instead of letting `Field` generate them.
