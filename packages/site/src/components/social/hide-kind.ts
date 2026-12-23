"use client";

// What "Show fewer like this" in a post's menu does here (#1707). Apart from
// feed-hide.ts, so a page with a post card does not load the feed's filter.
import { createContext, useContext } from "react";

/** How to hide a kind of post; undefined for a kind the filter lacks. */
export type HideKind = (kind: string) => (() => void) | undefined;

const HideKindContext = createContext<HideKind | null>(null);
export const HideKindProvider = HideKindContext.Provider;

/** Hides a kind of post here; null in a feed without a filter. */
export const useHideKind = () => useContext(HideKindContext);
