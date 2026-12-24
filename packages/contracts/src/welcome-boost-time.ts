/** The texts of a welcome boost without zod, for client bundles (`./welcome-boost` re-exports it). */

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

/**
 * "+50% XP and credits", "+50% XP and +30% credits" or "+50% XP". `sign`: the
 * game's chat needs the full-width one.
 */
export function welcomeBonusText(
	pct: number,
	creditPct = 0,
	sign = "%"
): string {
	const xp = `+${pct}${sign} XP`;
	if (creditPct <= 0) {
		return xp;
	}
	return creditPct === pct
		? `${xp} and credits`
		: `${xp} and +${creditPct}${sign} credits`;
}

/** "6d 23h", "5h 12m", "12m"; "" once it is over. As `!boosts` shows it. */
export function boostTimeLeft(until: string, now: number): string {
	const ms = Date.parse(until) - now;
	if (!(ms > 0)) {
		return "";
	}
	const minutes = Math.max(1, Math.floor(ms / MINUTE_MS));
	const days = Math.floor(minutes / DAY_MINUTES);
	const hours = Math.floor((minutes % DAY_MINUTES) / HOUR_MINUTES);
	const rest = minutes % HOUR_MINUTES;
	const parts = days > 0 ? [`${days}d`] : [];
	if (hours > 0) {
		parts.push(`${hours}h`);
	}
	if (days === 0 && rest > 0) {
		parts.push(`${rest}m`);
	}
	return parts.join(" ");
}
