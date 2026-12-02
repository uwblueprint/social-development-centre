"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import type { TagColor } from "@/components/ui/Tag";
import { Tag } from "@/components/ui/Tag";
import { TagCombobox } from "@/components/ui/TagCombobox";
import { MAX_TAG_NAME, existingTag } from "@/lib/tagMatch";

/**
 * The kit's TagCombobox, plus "Create “name”" for a typed name that isn't a tag yet. A typed name that is an
 * existing tag (ignoring case, spaces and punctuation) is offered as that tag instead, first, so Enter or Tab picks it
 * and no duplicate is created. Leave `createLabel` out to pick
 * from existing tags only.
 */
export function TagPicker({
  value,
  options,
  colors,
  onValueChange,
  createLabel,
  ...rest
}: {
  value: string[];
  options: string[];
  colors: Record<string, TagColor | undefined>;
  onValueChange: (tags: string[]) => void;
  createLabel?: (query: string) => string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Drag tags, or Alt with Left or Right, to put them in order. */
  reorderable?: boolean;
  "aria-label"?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const [query, setQuery] = React.useState("");
  const name = query.trim();
  const match = name ? existingTag(name, options) : undefined;
  const create = match
    ? value.includes(match)
      ? null
      : {
          label: <Tag color={colors[match]}>{match}</Tag>,
          textValue: match,
          onSelect: () => onValueChange([...value, match]),
        }
    : createLabel && name
      ? {
          label: (
            <>
              <Icon icon={Plus} size={14} /> {createLabel(name)}
            </>
          ),
          textValue: createLabel(name),
          onSelect: () => {
            onValueChange([...value, name]);
          },
        }
      : null;

  return (
    <TagCombobox
      {...rest}
      options={options.map((t) => ({ value: t, label: t }))}
      value={value}
      onValueChange={onValueChange}
      getColor={(t) => colors[t]}
      onQueryChange={setQuery}
      leadingOption={create}
      maxLength={createLabel ? MAX_TAG_NAME : undefined}
    />
  );
}
