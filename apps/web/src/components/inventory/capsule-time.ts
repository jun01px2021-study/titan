// The words for a sealed Time Capsule (#935). The API decides whether it opens;
// this only says how long it still takes.
import { formatCountdown } from "../battlepass/pass-look";

interface CapsuleLike {
	opensAt?: string | null;
}

/** True while the copy is a Time Capsule that cannot be opened yet. */
export const isSealedCopy = (
	{ opensAt }: CapsuleLike,
	now = Date.now()
): boolean => Boolean(opensAt && new Date(opensAt).getTime() > now);

/** "Opens in 6d 4h", or that it can be opened. */
export function opensInText(opensAt: string, now = Date.now()): string {
	const left = formatCountdown(opensAt, now);
	return left ? `Opens in ${left}` : "Ready to open";
}
