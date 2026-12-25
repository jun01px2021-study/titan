/// <reference types="bun" />

// Deciding a ban appeal where it is shown (#2002): the three answers, and why
// one is not offered.
import { describe, expect, test } from "bun:test";
import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionForm } from "./ban-appeal-decide";

const YES = { ok: true, text: null };
const VOTE_RUNS = "A staff vote decides this appeal.";
const NO = { ok: false, text: VOTE_RUNS };

const APPEAL: AdminBanAppealDetail = {
	addedBy: null,
	ban: null,
	bans: [],
	can: { accept: YES, deny: YES, reply: YES, shorten: YES },
	createdAt: "2026-07-01T12:00:00.000Z",
	currentBan: null,
	decidedAt: null,
	decidedBy: null,
	decisionNote: null,
	earlier: [],
	evidence: [],
	id: "65f000000000000000000001",
	lastMessageAt: "2026-07-01T12:00:00.000Z",
	message: "Please check the demo.",
	messages: [],
	notes: [],
	number: 12,
	player: {
		avatar: null,
		id: "65f000000000000000000002",
		name: "Scout",
		role: "user",
		steamId: "76561198000000001",
	},
	status: "new",
	vote: null,
	waiting: true,
};

const decision = (can: Partial<AdminBanAppealDetail["can"]>) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<DecisionForm
				appeal={{ ...APPEAL, can: { ...APPEAL.can, ...can } }}
				root={false}
			/>
		</QueryClientProvider>
	);

const BUTTONS = ["Accept</button>", "Shorten</button>", "Deny</button>"];
const countOf = (page: string, text: string) => page.split(text).length - 1;

describe("DecisionForm", () => {
	test("offers all three answers", () => {
		const page = decision({});
		for (const button of BUTTONS) {
			expect(page).toContain(button);
		}
	});

	test("says once why no answer is allowed, without buttons", () => {
		const page = decision({ accept: NO, deny: NO, shorten: NO });
		expect(page).not.toContain("<button");
		expect(countOf(page, VOTE_RUNS)).toBe(1);
	});

	test("keeps the answers that are allowed and names the reason for the rest", () => {
		const page = decision({ shorten: NO });
		for (const button of BUTTONS) {
			expect(page).toContain(button);
		}
		expect(countOf(page, VOTE_RUNS)).toBe(1);
	});
});
