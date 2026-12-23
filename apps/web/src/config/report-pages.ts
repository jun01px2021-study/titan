/**
 * The two report forms (#1637): the one list behind their cards on
 * /support/report, the forms' own pages and the redirects of the old
 * `/support/report?type=` links (lib/addresses/account.ts).
 */
export const REPORT_PAGES = {
	bug: {
		description: "Found a bug, exploit or issue? Tell us how to reproduce it.",
		path: "/support/report/bug",
		title: "Report a bug",
	},
	player: {
		description:
			"Do not use evidence against users other than to report them. If you forced a user to break the rules to obtain evidence, you will be banned instead.",
		path: "/support/report/player",
		title: "Report a player",
	},
} as const;

export type ReportType = keyof typeof REPORT_PAGES;
