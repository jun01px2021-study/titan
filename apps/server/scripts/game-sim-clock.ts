// The virtual clock: `Date` is moved forward instead of waiting.

/* ------------------------------- virtual clock ------------------------------- */

// The match runs ~15x faster than real time, but the API checks occurredAt
// against its own clock (60 s deadline of immediate events, install-wide
// monotonic clock, future skew). The API runs in this process, so both sides
// share one virtual clock: the wall clock plus a skip that only grows (each
// counter window jumps the clock to the window's end, like 15 s of play).
// A Proxy (not a subclass) so every instance stays a plain Date for Mongoose
// and BSON.
export const RealDate = Date;
let skipMs = 0;
globalThis.Date = new Proxy(RealDate, {
	construct(target, args, newTarget) {
		return args.length === 0
			? new target(target.now() + skipMs)
			: Reflect.construct(target, args, newTarget);
	},
	get(target, prop, receiver) {
		if (prop === "now") {
			return () => target.now() + skipMs;
		}
		return Reflect.get(target, prop, receiver);
	},
});

/** Move the shared clock forward to `unixSeconds` (never backwards). */
export function advanceClockTo(unixSeconds: number) {
	skipMs = Math.max(skipMs, unixSeconds * 1000 - RealDate.now());
}
export const nowSeconds = () => Math.floor(Date.now() / 1000);
