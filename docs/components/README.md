# Component docs

Each doc covers when to use it, its API, a working example, content rules, and accessibility notes. Read the doc before using a component for the first time (see `AGENTS.md`).

## Actions
- [Button](./Button.md) — a clickable control for a single action.
- [Toggle](./Toggle.md) — a single pressable on/off button.
- [ToggleGroup](./ToggleGroup.md) — a segmented control for switching between a few options.
- [DropdownMenu](./DropdownMenu.md) — a trigger-opened menu of actions.

## Forms
- [Checkbox](./Checkbox.md) — a tri-state boolean selection.
- [Label](./Label.md) — the visible label for a form control.
- [Input](./Input.md) — a single-line text field.
- [SearchField](./SearchField.md) — a single-line text field for filtering a list.
- [Textarea](./Textarea.md) — a multi-line text field with a character counter.
- [FileUpload](./FileUpload.md) — pick or drag in one file, with type and size checks; `FileUploadButton` for Replace.
- [Select](./Select.md) — pick one option from a list, dropdown or searchable.
- [CreatableCombobox](./CreatableCombobox.md) — pick an existing option or create one inline.
- [RadioGroup](./RadioGroup.md) — mutually exclusive options.
- [ColorSwatchPicker](./ColorSwatchPicker.md) — pick a tag colour from round swatches.
- [Switch](./Switch.md) — an immediate-effect on/off setting.
- [Slider](./Slider.md) — a labeled numeric range with synced number inputs.
- [SortableList](./SortableList.md) — a list people put in their own order, dragged by a handle or moved with Up and Down.
- [DatePicker](./DatePicker.md) — a typed date field with an assistive calendar.
- [RangeCalendar](./RangeCalendar.md) — a month calendar for before, after or between dates.
- [DateRulePicker](./DateRulePicker.md) — a date rule as text that opens Before / After / Between and a range calendar.
- [MonthRangePicker](./MonthRangePicker.md) — a field that picks one month or a run of months, with an optional "All time".
- [TagCombobox](./TagCombobox.md) — pick several options from a list as tags in one field.
- [TagInput](./TagInput.md) — free-text entries (e.g. email addresses) as removable tags in one field.
- [Tag](./Tag.md) — static, selectable, and removable pill chips.

## Overlays
- [Dialog](./Dialog.md) — a modal window for a focused task.
- [AlertDialog](./AlertDialog.md) — a modal that requires an explicit confirm or cancel.
- [CommandPalette](./CommandPalette.md) — search in a modal: type, arrow to a result, Enter to go.
- [Sheet](./Sheet.md) — a right-anchored panel for viewing/editing one record.
- [Popover](./Popover.md) — a small dismissible panel anchored to a trigger.
- [HoverCard](./HoverCard.md) — a read-only preview panel on hover/focus.
- [Tooltip](./Tooltip.md) — a short label supplementing a control's meaning.
- [Toast](./Toast.md) — a transient notification with an optional action.

## Display & navigation
- [Card](./Card.md) — a bordered container for a block of content.
- [Badge](./Badge.md) — a small inline status or category label.
- [Progress](./Progress.md) — a determinate completion bar.
- [Separator](./Separator.md) — a 1px hairline divider.
- [ScrollArea](./ScrollArea.md) — a styled scrollable region.
- [Tabs](./Tabs.md) — switch between panels of related content.
- [Accordion](./Accordion.md) — expandable/collapsible sections.
- [Collapsible](./Collapsible.md) — a single expandable/collapsible region.
- [ListRow](./ListRow.md) — a dense, clickable row for lists and simple tables.
- [Table](./Table.md) — a semantic data table with column headers, row dividers and an optional clickable row.
- [TruncatedText](./TruncatedText.md) — one line of text that ends in an ellipsis, with the full text on hover when cut off.
- [EmptyState](./EmptyState.md) — an empty list, section or no-results placeholder.
- [Pagination](./Pagination.md) — page summary, Previous/Next and page numbers for a paged list.

## Foundations
- [DisabledReason](./DisabledReason.md) — explain why a control is disabled or read-only.
- [Field](./Field.md) — labels a form control with hint, error, and required state.
- [ErrorSummary](./ErrorSummary.md) — a persistent summary of a long form's errors, linked to the fields.
- [Icon](./Icon.md) — a consistent wrapper around `lucide-react` glyphs.

## Forms and the backend
- [SubmitButton](./SubmitButton.md): pending-aware submit for server-action forms. See also [docs/backend](../backend/README.md).

## Patterns
- [SidebarLayout](../patterns/SidebarLayout.md): app shell with left navigation (the admin portal), with grouped sections.
- [ListPage](../patterns/ListPage.md): header, search, tabs and table for a section that is mostly one list.
- [PageLoading](../patterns/PageLoading.md): a route's `loading.tsx`.
- [SkipLinks](../patterns/SkipLinks.md): keyboard links past the sidebar.

## Review tools
`keepOpenForBugBash` and `keepOpenForBugBashPointer` (`src/components/ui/internal.tsx`) are in every overlay (Dialog, AlertDialog, Sheet, Popover, HoverCard, DropdownMenu, Select, Tooltip, DatePicker, CommandPalette and the comboboxes). They keep an overlay open while someone uses the comment tool on it, and do nothing when the tool isn't on the page. They are for review only: remove them, and their calls, with the tool before launch. Don't use them in feature code.
