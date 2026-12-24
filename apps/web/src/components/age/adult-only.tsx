"use client";

import type { ReactNode } from "react";

import { useIsMinor } from "./use-minor";

/** Left out for a player who said they are under 18: links to games of chance. */
export function AdultOnly({ children }: { children: ReactNode }) {
	return useIsMinor() ? null : children;
}
