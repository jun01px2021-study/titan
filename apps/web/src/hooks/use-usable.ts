"use client";

import { useEffect, useState } from "react";

import { whenUsable } from "@/lib/when-usable";

/**
 * True once the page can be used (lib/when-usable.ts), and from then on. What
 * is heavy, a 3D figure, waits for it behind its still picture.
 */
export function useUsable(): boolean {
	const [usable, setUsable] = useState(false);
	useEffect(() => whenUsable(() => setUsable(true)), []);
	return usable;
}
