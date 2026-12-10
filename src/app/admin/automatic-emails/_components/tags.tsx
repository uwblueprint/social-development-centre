"use client";

import { createContext, useContext } from "react";
import type { TagColor } from "@/components/ui/Tag";
import { TAGS, TIERS, tagColor } from "../_data";

/** The tags and tiers the pickers, chips and pills offer, by name. The demo's by default; the real ones from the page. */
export interface TagList {
  names: string[];
  color: (name: string) => TagColor | undefined;
  tiers: string[];
}

const TagsContext = createContext<TagList>({ names: TAGS, color: tagColor, tiers: TIERS });

export const TagsProvider = TagsContext.Provider;
export const useTags = () => useContext(TagsContext);
