// GitHub issues on the staff board (#497), from the stored copy the
// `github-issues-sync` job keeps (./github-sync.ts).
import { type GithubIssue, GithubIssueModel } from "@hype/db";

import {
	type BoardItem,
	type BoardPart,
	doneSince,
	MAX_DONE,
	MAX_OPEN,
} from "./item";
import { issueColumn, issueMoves, issuePriority, isUrgent } from "./state";

function cardOf(row: GithubIssue): BoardItem {
	const state = { labels: row.labels, open: row.state === "open" };
	const priority = issuePriority(row.labels);
	return {
		assignees: row.assignees,
		column: issueColumn(state),
		detail: null,
		href: row.url,
		issue: null,
		key: `issue:${row.number}`,
		kind: "issue",
		label: `Issue #${row.number}`,
		// The priority is shown on its own.
		labels: row.labels.filter((label) => !label.startsWith("priority:")),
		moves: issueMoves(state),
		number: row.number,
		priority,
		source: "github",
		title: row.title,
		updatedAt: (row.closedAt ?? row.updatedAt).toISOString(),
		urgent: isUrgent(priority),
		where: null,
	};
}

export async function readIssues(): Promise<BoardPart> {
	const [open, done] = await Promise.all([
		GithubIssueModel.find({ state: "open" })
			.sort({ number: -1 })
			.limit(MAX_OPEN + 1)
			.lean<GithubIssue[]>(),
		GithubIssueModel.find({ closedAt: { $gte: doneSince() }, state: "closed" })
			.sort({ closedAt: -1 })
			.limit(MAX_DONE)
			.lean<GithubIssue[]>(),
	]);
	return {
		cut: open.length > MAX_OPEN ? ["github"] : [],
		items: [...open.slice(0, MAX_OPEN), ...done].map(cardOf),
	};
}
