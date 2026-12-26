// How often a pet can breed and how long it rests between (#2017). Apart from
// the other rules (./breeding), because every item card shows it.
//
// Pure data and functions, no zod: web, native and the server import this file.

/**
 * Days a pet rests after its first, second, ... litter, from the moment it is
 * paid. The first is longer than the egg takes; after the last it is done.
 */
export const PET_REST_DAYS = [4, 7, 11, 16] as const;

/** Litters a pet can have in its life. */
export const PET_LITTER_LIMIT = PET_REST_DAYS.length + 1;

const DAY_MS = 86_400_000;

/** Whether a pet rests. `restsUntil` is absent for one that never bred. */
export const isRestingPet = (
	restsUntil: Date | null | undefined,
	now: Date
): boolean => Boolean(restsUntil && now.getTime() < restsUntil.getTime());

/**
 * Until when a pet rests that had `litters` before this one, paid at `now`; null
 * after its last, because it never breeds again.
 */
export function petRestsUntil(litters: number, now: Date): Date | null {
	const days = PET_REST_DAYS[litters];
	return days === undefined ? null : new Date(now.getTime() + days * DAY_MS);
}

/** "30 December", in UTC. */
export const petDay = (at: Date): string =>
	at.toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		timeZone: "UTC",
	});

/** "2 of 5", "2 of 5, rests until 30 December"; "" for one that never bred. */
export function petLittersText(
	litters: number,
	restsUntil: Date | null,
	now: Date
): string {
	if (litters < 1) {
		return "";
	}
	const rests =
		restsUntil && isRestingPet(restsUntil, now)
			? `, rests until ${petDay(restsUntil)}`
			: "";
	return `${litters} of ${PET_LITTER_LIMIT}${rests}`;
}
