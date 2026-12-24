"use client";

import { loadSubtitles } from "@hype/contracts/balance/subtitles";
import type { ReactNode } from "react";

loadSubtitles();

/** Its children can read the subtitles; see ./balance-base.tsx. */
export function WithSubtitles({ children }: { children: ReactNode }) {
	return children;
}
