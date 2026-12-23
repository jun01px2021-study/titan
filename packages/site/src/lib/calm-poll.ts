import { isLite } from "./a11y";

/**
 * In low performance mode (#1646) counters and lists ask a third as often.
 * Faster polls stay: they follow a game that is running right now.
 */
const LITE_POLL_FACTOR = 3;
const LITE_SLOWS_FROM_MS = 10_000;
export const calmer = (ms: number) =>
	ms >= LITE_SLOWS_FROM_MS && isLite() ? ms * LITE_POLL_FACTOR : ms;
