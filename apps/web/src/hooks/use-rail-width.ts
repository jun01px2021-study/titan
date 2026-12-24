"use client";

import { paneWidthStore } from "@/hooks/pane-width-store";
import { railWidth } from "@/lib/rail-width";

/** The sidebar's width, as the player dragged it (#1820). */
const store = paneWidthStore(railWidth);

export const setRailWidth = store.set;
export const useRailWidth = store.useWidth;
