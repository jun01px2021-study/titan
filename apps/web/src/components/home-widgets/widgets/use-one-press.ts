"use client";

import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { pressLock } from "@/components/bulk-jobs/press-lock";

/** Longer than a double tap: the next row slides up under the finger. */
const SHORTEST_MS = 600;

export interface OnePress {
	/** What runs now, by its id; null when nothing does. */
	busy: string | null;
	press: (id: string, run: () => Promise<unknown>) => void;
}

/**
 * One action at a time for a part of the Quick access card (#2049), until the
 * list it changed (`queryKey`) is in again. So a double tap never uses two
 * foods, and never hits the row that moved up. The action says itself what
 * went wrong.
 */
export function useOnePress(queryKey: QueryKey): OnePress {
	const client = useQueryClient();
	const [lock] = useState(pressLock);
	const [busy, setBusy] = useState<string | null>(null);

	async function work(run: () => Promise<unknown>) {
		await Promise.allSettled([run()]);
		// The action asked for the list already: wait for that answer.
		await client.refetchQueries(
			{ queryKey, type: "active" },
			{ cancelRefetch: false }
		);
	}

	const press: OnePress["press"] = (id, run) =>
		lock.press(() => {
			setBusy(id);
			Promise.allSettled([
				work(run),
				new Promise((resolve) => setTimeout(resolve, SHORTEST_MS)),
			]).then(() => {
				setBusy(null);
				lock.done();
			});
		});
	return { busy, press };
}
