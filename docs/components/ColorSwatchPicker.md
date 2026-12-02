# ColorSwatchPicker

A compact grid of round swatches for choosing a tag's colour: grey (no colour) first, then the kit's tag colours. The chosen swatch shows a check.

## Use when / Don't use when
- Choosing a tag's colour: in a popover on the tag, or in a "New tag" form.
- Any other one-of-many choice: use `RadioGroup` or `Select`, where each option has a text label.
- Colours outside the tag palette: there's no free colour picker in the kit.

## API
```tsx
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
```
- `value: TagColor | undefined`: the chosen colour; `undefined` is grey (no colour).
- `onValueChange(color)`: runs when a different swatch is picked (not when the chosen one is clicked again, and not while arrowing).
- `aria-label` (required): names the group, e.g. "Colour".
- `colors?`: the colours offered after grey, in order. Defaults to every `TAG_COLORS`. Pass a shorter list when a colour means grey in storage (real tags store grey as `stone`).

## Example
```tsx
<Popover open={open} onOpenChange={setOpen}>
  <PopoverTrigger asChild>…</PopoverTrigger>
  <PopoverContent showArrow={false} showClose={false} aria-label="Colour of Volunteer">
    <ColorSwatchPicker
      aria-label="Colour"
      value={tag.color}
      onValueChange={(c) => {
        setOpen(false);
        save(c);
      }}
    />
  </PopoverContent>
</Popover>
```

## Content rules
Each swatch is named by its colour ("Sky", "Grey"). In a form, put a visible "Colour" label above the grid.

## Accessibility
- A radio group: `role="radiogroup"` with `role="radio"` swatches and `aria-checked`. Tab lands on the chosen swatch; arrow keys move (Up and Down by a row, Home and End to the ends); Space or Enter picks. Moving never picks, so a picker that saves on change saves once.
- The chosen swatch shows a check, never colour alone.
- Swatches are filled with each colour's strongest tag tone (`--tag-<colour>-text`; grey is `--color-text-muted`), at least 3:1 against the page in both themes, so the fill is its own edge. The kit focus ring shows on keyboard focus.

## Don't
1. Use it for anything but a tag colour.
2. Save on every arrow key: listen to `onValueChange`, which only fires on a pick.
3. Drop the `aria-label`.
