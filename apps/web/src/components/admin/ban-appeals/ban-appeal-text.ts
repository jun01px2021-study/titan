// Words and tones of a ban appeal, shared by the list, the page and the
// dialogs (/admin/ban-appeals, #1629).
import type {
	BanAppealDateFilter,
	BanAppealStatusFilter,
} from "@hype/contracts/admin-ban-appeals";
import {
	BAN_APPEAL_STATUS_TEXT,
	BAN_APPEAL_STATUSES,
	type BanAppealState,
} from "@hype/contracts/ban-appeal";

import type { Tone } from "@/components/admin/kit/status-pill";

export const STATUS_TONE: Record<BanAppealState, Tone> = {
	accepted: "good",
	denied: "bad",
	new: "accent",
	reviewing: "wait",
	shortened: "good",
};

export const STATUS_OPTIONS: {
	label: string;
	value: BanAppealStatusFilter;
}[] = [
	{ label: "All", value: "all" },
	{ label: "Open", value: "open" },
	...BAN_APPEAL_STATUSES.map((value) => ({
		label: BAN_APPEAL_STATUS_TEXT[value],
		value,
	})),
];

export const DATE_OPTIONS: { label: string; value: BanAppealDateFilter }[] = [
	{ label: "Any time", value: "all" },
	{ label: "7 days", value: "7d" },
	{ label: "30 days", value: "30d" },
	{ label: "90 days", value: "90d" },
	{ label: "A year", value: "365d" },
];
