"use client";

import { useEffect, useState } from "react";

import { whenJudged } from "@/lib/when-judged";

/**
 * True once the page can be used and low performance mode is on if this device
 * needs it (lib/when-judged.ts), and from then on. What is heavy, a 3D figure,
 * waits for it behind its still picture.
 */
export function useUsable(): boolean {
	const [usable, setUsable] = useState(false);
	useEffect(() => whenJudged(() => setUsable(true)), []);
	return usable;
}
