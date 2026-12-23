"use client";

// What the Mission Maker remembers about picking options (#1618), on this
// device: the last ones picked, and whether Rafmod's are hidden (#919).

import { useCallback, useMemo } from "react";

import { useStoredValue } from "@/hooks/use-stored-value";

const KEY = "titan:mission-maker";
const MAX_RECENT = 12;

const readList = (stored: string | null) =>
	(stored ?? "").split("\n").filter(Boolean);

/** The last picked names of a list, newest first, and a way to add one. */
export function useRecent(
	list: string
): [readonly string[], (name: string) => void] {
	const [stored, setStored] = useStoredValue(`${KEY}:recent:${list}`);
	const recent = useMemo(() => readList(stored), [stored]);
	const add = useCallback(
		(name: string) =>
			setStored(
				[name, ...readList(stored).filter((other) => other !== name)]
					.slice(0, MAX_RECENT)
					.join("\n")
			),
		[setStored, stored]
	);
	return [recent, add];
}

/** Hides everything only Rafmod reads, for a mission any server can run. */
export function useStandardOnly(): [boolean, (on: boolean) => void] {
	const [stored, setStored] = useStoredValue(`${KEY}:standard-only`);
	const set = useCallback(
		(on: boolean) => setStored(on ? "1" : null),
		[setStored]
	);
	return [stored === "1", set];
}
