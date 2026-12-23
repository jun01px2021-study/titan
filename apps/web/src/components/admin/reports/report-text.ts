// Words and filter values of the staff Reports section (#1629). Statuses and
// sorting are the ones of the bug reports (../bug-reports/bug-report-text.ts).
import {
	REPORT_CATEGORIES,
	REPORTS_PATH,
	type ReportCategory,
	type ReportRow,
} from "@hype/contracts/admin-reports";
import {
	BUG_REPORT_SORTS,
	BUG_REPORT_STATUSES,
	type BugReportSort,
	type BugReportStatus,
} from "@hype/contracts/bug-reports";
import type { Route } from "next";

export const REPORTS_KEY = ["admin", "reports"] as const;

export const reportHref = (number: number) =>
	`${REPORTS_PATH}/${number}` as Route;

/** The list's filters as the address keeps them ("" = the default). */
export const REPORT_FILTER_DEFAULTS = {
	category: "",
	q: "",
	reporter: "",
	sort: "newest",
	status: "open",
};
export type ReportFilterKey = keyof typeof REPORT_FILTER_DEFAULTS;

const USER_ID = /^[a-f0-9]{24}$/i;

const pick = <T extends string>(
	value: string,
	values: readonly T[]
): T | undefined => values.find((v) => v === value);

/** The address's filters, checked: unknown values fall back to the default. */
export function readReportFilters(f: Record<ReportFilterKey, string>) {
	return {
		category: pick<ReportCategory>(f.category, REPORT_CATEGORIES),
		q: f.q.trim() || undefined,
		reporter: USER_ID.test(f.reporter) ? f.reporter : undefined,
		sort: pick<BugReportSort>(f.sort, BUG_REPORT_SORTS) ?? "newest",
		status: pick<BugReportStatus>(f.status, BUG_REPORT_STATUSES) ?? "open",
	};
}
export type ReportFilters = ReturnType<typeof readReportFilters>;

export const CATEGORY_OPTIONS = [
	{ label: "Any category", value: "" },
	...REPORT_CATEGORIES.map((value) => ({ label: value, value })),
];

const ABOUT_WORDS: Record<string, string> = {
	comment: "A comment",
	contract: "A contract",
	post: "A post",
	thread: "A forum thread",
	trade: "A trade",
	trade_post: "A trade post",
};

/** What was reported, in a few words: a player by name, or the kind. */
export function aboutWords(about: ReportRow["about"]): string | null {
	if (!about) {
		return null;
	}
	return about.type === "player"
		? about.id
		: (ABOUT_WORDS[about.type] ?? about.type.replaceAll("_", " "));
}
