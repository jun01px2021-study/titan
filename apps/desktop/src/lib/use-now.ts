import { useEffect, useState } from "react";

const EVERY_MS = 30_000;

const watchers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function tick() {
	for (const notify of watchers) {
		notify();
	}
}

/** Ticks only while someone watches and the page can be seen. */
function follow() {
	const wanted = watchers.size > 0 && document.visibilityState !== "hidden";
	if (wanted && timer === undefined) {
		timer = setInterval(tick, EVERY_MS);
	} else if (!wanted && timer !== undefined) {
		clearInterval(timer);
		timer = undefined;
	}
}

function onVisibility() {
	follow();
	// Back in sight: the times are right at once.
	if (document.visibilityState !== "hidden") {
		tick();
	}
}

/**
 * Calls `notify` every half minute until the returned function is called: one
 * timer for every time on the page, and none while it is hidden (#1459).
 */
export function watchTime(notify: () => void): () => void {
	if (watchers.size === 0) {
		document.addEventListener("visibilitychange", onVisibility);
	}
	watchers.add(notify);
	follow();
	return () => {
		watchers.delete(notify);
		if (watchers.size === 0) {
			document.removeEventListener("visibilitychange", onVisibility);
		}
		follow();
	};
}

/** Re-renders every half minute, so "ends in" stays true between fetches. */
export function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => watchTime(() => setNow(Date.now())), []);
	return now;
}
