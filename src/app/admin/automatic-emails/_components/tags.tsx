"use client";

import { createContext, useContext } from "react";
import type { TagColor } from "@/components/ui/Tag";
import { TAGS, tagColor } from "../_data";

/** The tags the pickers, chips and pills offer, by name. The demo's by default; the real ones from the page. */
export interface TagList {
  names: string[];
  color: (name: string) => TagColor | undefined;
}

const TagsContext = createContext<TagList>({ names: TAGS, color: tagColor });

export const TagsProvider = TagsContext.Provider;
export const useTags = () => useContext(TagsContext);
