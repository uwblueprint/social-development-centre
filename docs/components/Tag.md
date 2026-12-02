# Tag

A small pill with one look everywhere (grey fill, hairline border, small text), shared with the pills in `TagCombobox`. A static label (`Tag`), a togglable filter chip (`SelectableTag`), or a removable selection chip (`RemovableTag`).

## Use when / Don't use when
- `Tag`: a static, non-interactive label (status, category).
- `SelectableTag`: multi-select pickers where several chips can be toggled on/off (topics, filters).
- `RemovableTag`: showing the current selections made elsewhere, each removable on its own.
- Choosing exactly one value — use `RadioGroup` or `Select`, not tags.

## API
```tsx
import { Tag, SelectableTag, RemovableTag, TagList } from "@/components/ui/Tag";
```
- `Tag`: plain `<span>` props, `children`.
- `Tag` and `RemovableTag` take an optional `color?: TagColor`, one of ten calm hues (`stone`, `rose`, `pink`, `orange`, `amber`, `emerald`, `teal`, `sky`, `indigo`, `violet`; `TAG_COLORS`, in palette order): `--tag-*-bg` fill (Tailwind 50) and `--tag-*-text` (800, 6.8:1 or better; dark mode 200 text, 8.5:1 or better), no border. Without it they are grey. Use it when each tag has its own colour (member tags); keep the label, so colour is never the only signal. `TAG_COLORS` and `TagColor` live in `src/components/ui/tagColors.ts` (a module with no `"use client"`, so server code can read them; `Tag.tsx` re-exports them). Tags are listed in one order everywhere: `sortTags(tags, nameOf, colorOf)` and `sortTagNames(names, colors)` from `src/lib/sortTags.ts` sort by colour in palette order, uncoloured last, then A to Z. To let people choose a colour, use [ColorSwatchPicker](./ColorSwatchPicker.md). `tagColorStyle(color)` gives the same look to custom pills built on `tagPill`. `SelectableTag` keeps its hairline border.
- `SelectableTag({ selected?: boolean, disabled?: true, disabledReason, ...button props })` — sets `aria-pressed`; shows a check/plus icon plus color change. `disabled` needs `disabledReason: DisabledReasonText` (ask the owner; `null` only if they decline). See Disabled.
- `RemovableTag({ children, onRemove: () => void, ...span props })` — auto-labels its remove button when `children` is a string.
- `TagList` — flex-wrap container with the standard gap.

## Example
```tsx
<TagList role="group" aria-label="Available topics">
  {topics.map((t) => (
    <SelectableTag key={t} selected={selected.includes(t)} onClick={() => toggle(t)}>
      {t}
    </SelectableTag>
  ))}
</TagList>
```

## Disabled
A disabled `SelectableTag` uses `aria-disabled` (not the native attribute), so it stays in the tab order and its reason is reachable: the kit `Tooltip` shows `disabledReason` on hover, focus or tap. It can't be toggled (clicks do nothing), has muted `--color-text-muted` text (7.6:1, still readable), a dashed `--color-border-strong` border and a not-allowed cursor, so it isn't carried by color alone. Use it for caps, e.g. Opportunities topics at 3: "You can choose up to 3 topics. Unselect one to choose another."

```tsx
<SelectableTag disabled disabledReason="You can choose up to 3 topics. Unselect one to choose another.">
  Housing
</SelectableTag>
```

## Content rules
Short nouns (1–3 words), sentence case, no trailing punctuation. Keep a group's tags parallel in form.

## Accessibility
`SelectableTag` never relies on color alone — it also swaps the leading icon (plus → check) and keeps a fixed width so toggling never reflows the row. `RemovableTag`'s × button always gets a descriptive label. Wrap a `TagList` of pickers in `role="group"` with a group `aria-label`.

## Don't
1. Using `SelectableTag` for a single-choice picker — use `RadioGroup`.
2. Leaving a `RemovableTag` unlabeled when `children` isn't plain text.
3. Forgetting the group `aria-label` on a `TagList` of pickers.
4. Styling `aria-disabled` tags locally or wrapping them in `DisabledArea`: pass `disabled` and `disabledReason`.
