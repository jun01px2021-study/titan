/// <reference types="bun" />

// The vote on a ban (#2002), the same in the list and on its page: who gets
// buttons, who reads why there are none, and what root gets on top.
import { describe, expect, test } from "bun:test";
import type { BanReviewDetail } from "@hype/contracts/ban-reviews";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { BanVote } from "./ban-vote";

const REVIEW: BanReviewDetail = {
	ban: { expiresAt: null, issuedBy: null, permanent: true, reason: "Aimbot" },
	canVote: true,
	closingNote: null,
	createdAt: "2026-07-01T12:00:00.000Z",
	decidedAt: null,
	decidedBy: null,
	dueAt: "2026-07-08T12:00:00.000Z",
	eligible: 4,
	evidence: [],
	falseBan: null,
	id: "65f000000000000000000001",
	kind: "ban",
	lift: 1,
	myVote: null,
	outcome: null,
	override: false,
	player: {
		avatar: null,
		id: "65f000000000000000000002",
		name: "Scout",
		steamId: "76561198000000001",
	},
	requestedBy: null,
	requestReason: null,
	required: 2,
	status: "open",
	ticketNumber: null,
	uphold: 0,
	votes: [],
	waitingOn: [],
};

const vote = (review: Partial<BanReviewDetail>, root = false) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<BanVote review={{ ...REVIEW, ...review }} root={root} />
		</QueryClientProvider>
	);

const NO_VOTE = "you issued the ban";
const BUTTONS = ["Keep the ban</button>", "Lift the ban</button>"];

describe("BanVote", () => {
	test("a voter keeps or lifts the ban right there", () => {
		const page = vote({});
		expect(page).toContain("Your vote");
		for (const button of BUTTONS) {
			expect(page).toContain(button);
		}
		expect(page).not.toContain("Decide as root");
		expect(page).not.toContain(NO_VOTE);
	});

	test("who issued the ban reads why they can't vote", () => {
		const page = vote({ canVote: false });
		expect(page).toContain(NO_VOTE);
		expect(page).not.toContain("Lift the ban</button>");
	});

	test("who voted already gets no buttons and no excuse", () => {
		const page = vote({ canVote: false, myVote: "lift" });
		expect(page).not.toContain(NO_VOTE);
		expect(page).not.toContain("Lift the ban</button>");
	});

	test("root decides an open case, also without a vote", () => {
		const page = vote({ canVote: false, required: 0 }, true);
		expect(page).toContain("Decide as root");
		expect(page).not.toContain(NO_VOTE);
	});

	test("a decided case has words instead of buttons", () => {
		const page = vote(
			{
				canVote: false,
				closingNote: "The demo shows it.",
				outcome: "upheld",
				status: "closed",
			},
			true
		);
		expect(page).toContain("The demo shows it.");
		expect(page).not.toContain("Decide as root");
		expect(page).not.toContain(NO_VOTE);
	});
});
