# TagCombobox

Pick several options from a known list, shown as tags inside one field. Typing searches the list.

## Use when / Don't use when
- Choosing several values from a set the app already knows (member tags, interests), especially when the set may grow.
- Free-text entries such as email addresses: use `TagInput`.
- One value: use `Select`.
- A handful of options that should all stay visible: use `SelectableTag` in a `TagList`.

## API
```tsx
import { TagCombobox } from "@/components/ui/TagCombobox";
```
- `options: { value, label, hint?, group?, look? }[]`: `group` lists options with the same group together under a small heading (a tier list among tags); `look` draws the option and its tag as an outlined pill with an icon, with no tag colour, for something that isn't a tag (`{ icon, iconTone? }`). `hint` shows on the right of an option ("Moves from Has tag", or the person behind an email). Typing matches the hint as well as the label, so "Huang" finds `jesse@uwblueprint.org` listed beside "Jesse Huang".
- `value: string[]` with `onValueChange(next)`. Controlled.
- `placeholder?`: shown only while nothing is picked. Never the label.
- `readOnly?`: shows the tags with no field or remove buttons.
- `autoFocus?`: focuses the field and opens the list on mount, e.g. right after the condition is added.
- `bare?`: drops the field's own border, for use inside a box that already has one.
- `extraPills?: { key, index, node, onRemove }[]`: foreign pills (e.g. a date-range pill) shown among the tags at `index` (the tag count puts it last). Backspace selects and deletes it like a tag, calling `onRemove`. The placeholder shows only when there are no tags and no extra pills.
- `leadingOption?: { label, textValue, onSelect({ index }) } | null`: one special option listed first, above a 1px divider and the normal tags (e.g. a typed phrase turned into a date rule). It is highlighted by default and joins keyboard navigation. Selecting it calls `onSelect` (`index` = tags before the field), clears the text and keeps focus. While it is present the "No tags match" message is not shown.
- `leadingOptionAlways?`: lists the leading option even while the field is empty, pinned at the top, then the divider, then all tags (the divider shows whenever both the leading option and at least one tag are listed). Highlight starts on the first item. Without it the leading option is listed only while text is typed.
- `pillActions?(value) => { label, icon?, onSelect, danger? }[]`: a context menu for tags. Right-click a tag (the browser menu is not shown), or select it with Backspace and press Shift+F10 or the Menu key. Escape closes it and returns focus to the field. `danger` uses the danger color for destructive actions. Return an empty list for no menu.
- `queryMode?(query) => { filter, heading, icon, iconTone?, hide?, onPick } | null`: turns a typed shortcut (e.g. "-board") into a mode. The list shows every option matching `filter` (the text after the prefix; empty shows all), minus `hide`, under a small `heading`, each with `icon` before it (`iconTone: "danger"` paints it red). Picking calls `onPick(value)` instead of adding to `value`, then clears the text. Keyboard works as for normal options. Return null for normal behaviour; a `leadingOption` is not listed while a mode is active.
- `onQueryChange?(query)`: reports the typed text, so the caller can build a `leadingOption` from it.
- `maxLength?`: most characters the field takes, e.g. the longest name a new tag can have (People's tag picker passes 60).
- `getColor?(value) => TagColor | undefined`: a colour per tag, one of ten hues (`TAG_COLORS` in `tagColors.ts`; see `--tag-*` in tokens). Pills use the hue's 50 fill and 800 text, with no border; in the dropdown each option renders as the same pill, left-aligned, with the row's normal hover fill behind it. A pill selected for removal (Backspace) gets the 100 fill (`--tag-*-bg-strong`) instead of a border, and is announced. Text is 4.5:1 or better on both fills. The name is always in the pill, so colour is never the only signal. No colour = grey.
- `pillIcon?` and `pillIconTone?: "danger"`: a small icon before every tag's text; `"danger"` paints it `--color-danger`, e.g. a Ban icon on an exclusion list. The tag keeps its own colour.
- `getPillLook?(value) => { icon?, iconTone? } | undefined`: the look of a picked value's tag when it differs from its option's `look`, e.g. a red Ban on an excluded tier.
- `separator?: ReactNode`: rendered between consecutive tags, e.g. a small "or" / "and" connector. Not shown before the first tag, after the last, or beside the text field. It may be interactive (a ghost `Button`); give it its own `aria-label`. Not shown in `readOnly`.
- `reorderable?`: people can put the tags in their own order (e.g. a person's tags, where the first ones show first). Drag a tag to a new place: a copy follows the pointer, its place becomes an empty dashed slot, and the other tags make room as you go (Escape puts it back). With the keyboard, select a tag (Backspace, or Shift+Left / Shift+Right for several) and press Alt+Left / Alt+Right (Option on a Mac) to move it one place; it stays selected so the keys can be pressed again. Each move calls `onValueChange` with the new order and is announced ("Board moved to position 1 of 3"). A press only becomes a drag after the pointer moves 4px, so a click still places the field. Extra pills don't move. Use it only when the order means something.
- `onExtraMove?(key, index)`: called when adding a tag in the middle shifts an extra pill's `index`; store the new one.
- `disabled?`, `copy?` (overrides `tagComboboxCopy`).
- Render it inside `Field` and spread its props, or pass `aria-label`.

## Behaviour
- Focusing or clicking the field opens the list. Typing filters it; options already picked aren't listed.
- The list is portalled to `<body>`, so no dialog or sheet clips it. It stops wheel and touch-move events from reaching the page, so inside a dialog (whose scroll lock otherwise swallows the wheel) the list still scrolls and the page behind doesn't.
- The list closes when you click outside it, press Escape, or focus leaves the field (Tab). Picking an option keeps it open for the next pick.
- When the list is too narrow for an option and its hint side by side, the hint moves to its own line under the label.
- Typing matches anywhere in an option's label or hint, ignoring case.
- The field sets `autocomplete="off"`, so browsers don't offer past entries over the list. Chrome can still show saved addresses on a field whose label mentions email; a made-up token would stop that, but it isn't valid `autocomplete` and fails the accessibility check (axe `autocomplete-valid`).
- Click an option, or move with Arrow Up/Down and press Enter, to add it. The field clears and stays open for the next pick.
- Backspace in the empty field selects the last tag (darker fill and stronger border). A second Backspace removes it.
- After a removal, Backspace removes the next tag straight away for 5 seconds, without selecting first: the intent to delete is already clear.
- Escape deselects the tag, then closes the list.
- Selecting several tags, like text: Shift+Left / Shift+Right from the field (caret at the text edge) extend the selection one tag at a time from the field's position, and the opposite arrow shrinks it. Shift+Home / Shift+End extend to the first / last tag. Ctrl/Cmd+A in the empty field selects all. Shift+click a tag extends from the field to it. Selected tags use the stronger fill and are announced ("3 tags selected").
- Backspace or Delete with a selection removes all of it in one `onValueChange` call (one undo step) and leaves the field where they were ("Removed Housing, Youth and Board"). Typing, a plain arrow, Escape, clicking or leaving the field clears the selection. Extra pills in the selection are removed through their `onRemove`.
- The × on each tag is pointer-only; keyboard users use Backspace.
- With `reorderable`: Alt+Left / Alt+Right moves the selected tags one place. When it's on, the "selected" announcement says so.

## Content rules
- The empty list says "All tags are added" when nothing is typed and every option is picked, and `No tags match “query”` when typed text matches nothing. Override both through `copy` (`allAdded`, `noMatches(query)`).
Keep tags in the one tag order (`sortTags` in `src/lib/sortTags.ts`: by colour in palette order, then A to Z) wherever you list them. Option labels are the values people know (tag names). No "and" or "or" between tags: the screen explains the logic once, elsewhere.

## Accessibility
The field is a `combobox` with `aria-expanded`, `aria-controls` and `aria-activedescendant`; the list is a `listbox` of `option`s, and focus never leaves the field. The selected tag is marked with fill and outline, not color alone. Adding, selecting and removing are announced politely.

## Don't
1. Using it for free text: use `TagInput`.
2. Putting "or"/"and" between the tags.
3. Using the placeholder as the label.
