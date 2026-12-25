// Runs reads one after the other. For heavy reads that somebody can ask for all
// at once: every file of the sitemap was read in the same second on 25 Dec 2026,
// and the API stood still for 17 seconds (titan#2079).

/** A runner that starts each `work` only when the one before it has ended. */
export function oneAtATime(): <T>(work: () => Promise<T>) => Promise<T> {
	let last: Promise<unknown> = Promise.resolve();
	return (work) => {
		const run = last.then(work);
		// A failed read must not stop the ones behind it.
		last = run.catch(() => undefined);
		return run;
	};
}
