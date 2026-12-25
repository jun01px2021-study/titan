/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { VoteDetail, VoteResultRow } from "@/components/workshop/types";

import { loadVote, voteCard, voteResultLine } from "./vote-model";

const row = (text: string, percentage: number): VoteResultRow => ({
	count: percentage,
	optionId: text,
	percentage,
	text,
	ticketCount: 0,
	winner: false,
});

const detail = (
	over: Partial<VoteDetail> = {},
	vote: Partial<VoteDetail["vote"]> = {}
) =>
	({
		expired: false,
		results: [row("No", 37.6), row("Yes", 62.4), row("Maybe", 0)],
		resultsHidden: false,
		stats: { uniqueVoters: 1100, views: 1, votes: 1126, votingTickets: 0 },
		votingOpen: true,
		...over,
		vote: {
			author: { avatar: "", name: "Heavy" },
			banner: "https://media.titan.tf/vote.webp",
			deleted: false,
			descriptionHtml: "<p>We would pay for it.</p>",
			official: false,
			result: "pending",
			title: "More servers?",
			...vote,
		},
	}) as unknown as VoteDetail;

describe("voteCard", () => {
	test("shows the question, who asked it and the result so far", () => {
		expect(voteCard(detail())).toEqual({
			alt: 'Community vote by Heavy on titan.tf: "More servers?". So far: Yes 62%, No 38%',
			art: { kind: "cover", src: "https://media.titan.tf/vote.webp" },
			facts: [
				{ label: "Votes", value: "1,126" },
				{ label: "Status", value: "In progress" },
			],
			kind: "Community vote",
			person: { avatar: null, name: "Heavy" },
			text: "So far: Yes 62%, No 38%",
			title: "More servers?",
		});
	});

	test("says nothing about a result the page hides", () => {
		const card = voteCard(detail({ results: null, resultsHidden: true }));
		expect(card?.text).toBe("We would pay for it.");
		expect(JSON.stringify(card)).not.toContain("62%");
		expect(voteResultLine(detail({ resultsHidden: true }))).toBeNull();
	});

	test("masks a spoiler in the description", () => {
		const card = voteCard(
			detail(
				{ results: null, resultsHidden: true },
				{ descriptionHtml: '<p>It is <span class="spoiler">free</span></p>' }
			)
		);
		expect(card?.text).toBe("It is (spoiler)");
	});

	test("a closed vote says its result and status", () => {
		const card = voteCard(
			detail({ votingOpen: false }, { official: true, result: "accepted" })
		);
		expect(card).toMatchObject({
			kind: "Official vote",
			text: "Result: Yes 62%, No 38%",
		});
		expect(card?.facts?.[1]?.value).toBe("Accepted");
		expect(
			voteCard(detail({ expired: true, votingOpen: false }))?.facts?.[1]?.value
		).toBe("Ended");
	});

	test("a removed vote has no card", () => {
		expect(voteCard(detail({}, { deleted: true }))).toBeNull();
	});
});

test("a vote nobody answered has no result line", () => {
	expect(voteResultLine(detail({ results: [row("Yes", 0)] }))).toBeNull();
});

test("an old numeric id is not read: the page redirects it", async () => {
	expect(await loadVote("12")).toBeNull();
});
