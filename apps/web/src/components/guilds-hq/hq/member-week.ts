import type { HqMember, WeekMember } from "../types";

/** May this rank pick and pin? Officers and the owner. */
export const canLead = (rank: string | undefined): boolean =>
	rank === "owner" || rank === "officer";

/**
 * The members with their week, or null while the guild weekly system has
 * not sent one for every member (the HQ then shows no week numbers).
 */
export function weekMembers(members: HqMember[]): WeekMember[] | null {
	const known = members.filter((m): m is WeekMember => m.week !== undefined);
	return known.length > 0 && known.length === members.length ? known : null;
}
