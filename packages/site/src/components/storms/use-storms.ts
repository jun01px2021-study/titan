"use client";

import type { StormsAnswer } from "@hype/contracts/overcharge-storm";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api } from "@/lib/api-client";

import {
	nextStormAsk,
	type ShownStorm,
	STORM_RETRY_MS,
	shownStorm,
	stormTick,
} from "./storm-clock";

const STORMS_QUERY_KEY = ["events", "storms"] as const;
/** The longest a timer sleeps before it looks at the clock again. */
const LONGEST_SLEEP_MS = 60_000;

interface StormsRead {
	answer: StormsAnswer;
	/** The API's clock minus this browser's; null for the server's first read. */
	skew: number | null;
}

async function readStorms(): Promise<StormsRead> {
	const answer = await api.get<StormsAnswer>("/api/events/storms");
	return { answer, skew: Date.parse(answer.now) - Date.now() };
}

/** The API's time at `local`. An answer is never older than its own clock. */
const timeOf = ({ answer, skew }: StormsRead, local: number): number => {
	const told = Date.parse(answer.now);
	return skew === null ? told : Math.max(told, local + skew);
};

/**
 * The Overcharge Storm that is on or comes next, counted with the API's clock
 * (#1973). Everything on a page shares one read. `runningOnly` is for what
 * shows only during a Storm: it draws nothing new before one starts.
 */
export function useStorm({
	initial = null,
	runningOnly = false,
}: {
	/** The server's read, for the first paint. */
	initial?: StormsAnswer | null;
	runningOnly?: boolean;
} = {}): { now: number; pending: boolean; shown: ShownStorm | null } {
	const [spread] = useState(() => Math.random());
	const [local, setLocal] = useState(() => Date.now());
	const { data, isPending } = useQuery<StormsRead>({
		initialData: initial ? { answer: initial, skew: null } : undefined,
		// Shown at once, asked again at once: only a read of this browser
		// knows how far its clock is off.
		initialDataUpdatedAt: 0,
		queryFn: readStorms,
		queryKey: STORMS_QUERY_KEY,
		refetchInterval: ({ state }) =>
			state.data && state.status !== "error"
				? nextStormAsk(
						state.data.answer,
						timeOf(state.data, Date.now()),
						spread
					)
				: STORM_RETRY_MS,
		// Timers stop in a hidden tab.
		refetchOnWindowFocus: true,
	});

	useEffect(() => {
		if (!data) {
			return;
		}
		let timer: ReturnType<typeof setTimeout> | undefined;
		const draw = () => {
			const at = Date.now();
			setLocal(at);
			const wait = stormTick(data.answer, timeOf(data, at), runningOnly);
			if (wait !== null) {
				timer = setTimeout(draw, Math.min(wait, LONGEST_SLEEP_MS));
			}
		};
		draw();
		return () => clearTimeout(timer);
	}, [data, runningOnly]);

	const now = data ? timeOf(data, local) : local;
	return {
		now,
		pending: isPending,
		shown: data ? shownStorm(data.answer, now) : null,
	};
}
