"use client";

import * as React from "react";

/**
 * Tells the page holding the join page editor whether there are unpublished changes, so leaving the tab
 * can ask first. Its own file so the page doesn't load the editor (and its icon set) to provide it.
 */
export const JoinPageChangedContext = React.createContext<(changed: boolean) => void>(() => {});
