/**
 * The share card of a community vote (#435): the question, who asked it, the
 * result so far and its banner. The result shows only while the page shows it
 * signed out: not while players bet on it. Null for a removed vote.
 */
import { htmlToPlainText } from "@hype/contracts/html-text";

import { STATUS_OPTIONS, type VoteDetail } from "@/components/workshop/types";

import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { ALT_TEXT, countFact, OBJECT_ID, personOf } from "./social-text";
import { clampText } from "./text";
import { CARD_CACHE } from "./theme";

/** Options the result line names, the most voted first. */
const LEADERS = 3;
const OPTION_TEXT = 60;
const ALT_TITLE = 120;

type Result = Pick<VoteDetail, "results" | "resultsHidden" | "votingOpen">;

/** "So far: Yes 62%, No 38%"; null without votes or while it is hidden. */
export function voteResultLine({
	results,
	resultsHidden,
	votingOpen,
}: Result): string | null {
	if (resultsHidden || !results) {
		return null;
	}
	const leaders = results
		.filter((row) => row.percentage >= 1)
		.sort((a, b) => b.percentage - a.percentage)
		.slice(0, LEADERS)
		.map(
			(row) =>
				`${clampText(row.text, OPTION_TEXT)} ${Math.round(row.percentage)}%`
		);
	return leaders.length > 0
		? `${votingOpen ? "So far" : "Result"}: ${leaders.join(", ")}`
		: null;
}

/** The status as the vote page words it (voteStatusLabel). */
function statusOf({ expired, vote }: VoteDetail): string | undefined {
	if (vote.result === "pending") {
		return expired ? "Ended" : "In progress";
	}
	return STATUS_OPTIONS.find(({ value }) => value === vote.result)?.label;
}

export function voteCard(detail: VoteDetail): DetailCardModel | null {
	const { stats, vote } = detail;
	if (vote.deleted) {
		return null;
	}
	const kind = vote.official ? "Official vote" : "Community vote";
	const person = personOf(vote.author);
	const result = voteResultLine(detail);
	const status = statusOf(detail);
	return {
		alt: clampText(
			`${kind}${person ? ` by ${person.name}` : ""} on titan.tf: "${clampText(vote.title, ALT_TITLE)}"${result ? `. ${result}` : ""}`,
			ALT_TEXT
		),
		art: { kind: "cover", src: vote.banner || null },
		facts: [
			...countFact(stats.votes, "Vote"),
			...(status ? [{ label: "Status", value: status }] : []),
		],
		kind,
		person,
		text: result ?? (htmlToPlainText(vote.descriptionHtml) || null),
		title: vote.title,
	};
}

export async function loadVote(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && OBJECT_ID.test(id))) {
		return null;
	}
	// view=0: a drawn card is not a visit.
	const detail = await cardRead<VoteDetail>(
		`/api/workshop/votes/${id}?view=0`,
		CARD_CACHE.vote
	);
	return detail ? voteCard(detail) : null;
}
