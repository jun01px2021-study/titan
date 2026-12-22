// Words and tones of a staff application, shared by the list, the page and
// the editor (/admin/applications, #1363).
import type {
	ApplicationDateFilter,
	ApplicationEligibilityFilter,
	ApplicationRoleFilter,
	ApplicationStatus,
	ApplicationStatusFilter,
} from "@hype/contracts/admin-applications";
import {
	STAFF_POSITION_TITLES,
	STAFF_POSITIONS,
	type StaffPosition,
} from "@hype/contracts/staff-applications";
import type { EligibilityCheck } from "@hype/contracts/staff-eligibility";

import type { Tone } from "@/components/admin/kit/status-pill";

export const STATUS_TONE: Record<ApplicationStatus, Tone> = {
	accepted: "good",
	new: "accent",
	rejected: "bad",
	reviewing: "wait",
};

export const ROLE_OPTIONS: { label: string; value: ApplicationRoleFilter }[] = [
	{ label: "All roles", value: "all" },
	...STAFF_POSITIONS.map((value) => ({
		label: STAFF_POSITION_TITLES[value],
		value,
	})),
];

export const STATUS_OPTIONS: {
	label: string;
	value: ApplicationStatusFilter;
}[] = [
	{ label: "All", value: "all" },
	{ label: "New", value: "new" },
	{ label: "Reviewing", value: "reviewing" },
	{ label: "Accepted", value: "accepted" },
	{ label: "Rejected", value: "rejected" },
];

export const DATE_OPTIONS: { label: string; value: ApplicationDateFilter }[] =
	[
		{ label: "Any time", value: "all" },
		{ label: "7 days", value: "7d" },
		{ label: "30 days", value: "30d" },
		{ label: "90 days", value: "90d" },
		{ label: "A year", value: "365d" },
	];

export const ELIGIBILITY_OPTIONS: {
	label: string;
	value: ApplicationEligibilityFilter;
}[] = [
	{ label: "Anyone", value: "all" },
	{ label: "Eligible", value: "eligible" },
	{ label: "Not eligible", value: "not-eligible" },
];

/** "Moderator", "Card designer". */
export const positionText = (position: StaffPosition) =>
	STAFF_POSITION_TITLES[position];

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * What the applicant has against a requirement, for staff (the check's own
 * `detail` speaks to the applicant): "40 of 100 hours", "Not linked".
 */
export function checkProgress(c: EligibilityCheck): string {
	if (c.key === "discord") {
		return c.met ? "Linked" : "Not linked";
	}
	if (c.key === "cleanRecord") {
		if (c.met) {
			return "Clean record";
		}
		return c.unit === "yes"
			? "Banned now"
			: `Last ban ${plural(c.have, "day")} ago`;
	}
	if (c.unit === "level") {
		return `Level ${c.have} of ${c.need}`;
	}
	return `${c.have} of ${c.need} ${c.unit}`;
}
