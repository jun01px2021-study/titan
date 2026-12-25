/// <reference types="bun" />

// The staff decision on a mission sent in (#1490): which buttons an admin and
// a mod get, and that a decided mission has none. Rows of the list with it.
import { describe, expect, test } from "bun:test";
import type { MissionSubmissionDetail } from "@hype/contracts/mission-submissions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ReviewActions } from "./review-actions";
import { SubmissionRow } from "./submission-list";
import { DECIDED_TEXT } from "./submission-text";

const nothing = () => undefined;
const VERSION = /Version (?:<!-- -->)?\d/;
const VOTE_LINK = 'href="/admin/workshop-reviews/65f000000000000000000003"';
const VERSION_3 = /Version (?:<!-- -->)?3/;

const DETAIL: MissionSubmissionDetail = {
	allowCopy: true,
	approvedVersion: null,
	checks: [],
	decidedAt: null,
	decidedBy: null,
	id: "65f000000000000000000001",
	maker: {
		avatar: "",
		id: "65f000000000000000000002",
		name: "Scout",
		steamId: "76561198000000001",
	},
	map: "mvm_decoy",
	mapKnown: true,
	missionName: "mvm_decoy_night_shift",
	name: "Night Shift",
	needsRafmod: false,
	popfile: "WaveSchedule {}",
	reason: null,
	result: "pending",
	servers: [],
	slug: "abc",
	staffReviewId: "65f000000000000000000003",
	submittedAt: "2026-07-01T12:00:00.000Z",
	tests: [],
	thumbnail: "",
	tier: "normal",
	title: "Night Shift",
	version: 1,
	waveList: [{ credits: 600, robots: 12, tanks: 0 }],
	waves: 1,
};

const html = (node: ReactNode) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
	);

const actions = (
	admin: boolean,
	detail: Partial<MissionSubmissionDetail>,
	own = false
) =>
	html(
		<ReviewActions
			admin={admin}
			detail={{ ...DETAIL, ...detail }}
			onChanged={nothing}
			onSaved={nothing}
			own={own}
		/>
	);

describe("ReviewActions", () => {
	test("an admin sets where it plays, tests it and asks for changes", () => {
		const page = actions(true, {});
		for (const label of [
			VOTE_LINK,
			"Set where it plays",
			"Test on a server",
			"Ask for changes",
		]) {
			expect(page).toContain(label);
		}
	});

	test("a mod reads what admins do, without the buttons for it", () => {
		const page = actions(false, {});
		expect(page).toContain("Admins set where a mission plays");
		expect(page).not.toContain("Test on a server");
		expect(page).toContain(VOTE_LINK);
		expect(page).toContain("Ask for changes");
	});

	test("beside its vote its maker reads that only once", () => {
		const page = html(
			<ReviewActions
				admin
				detail={DETAIL}
				onChanged={nothing}
				onSaved={nothing}
				own
				voteHere
			/>
		);
		expect(page).toBe("");
	});

	test("nobody accepts or declines it here: the staff vote does", () => {
		const page = actions(true, {});
		expect(page).not.toContain("Accept");
		expect(page).not.toContain("Decline");
	});

	test("its maker has no buttons, whatever their role", () => {
		const page = actions(true, {}, true);
		expect(page).toContain("other staff decide on it");
		expect(page).toContain(VOTE_LINK);
		expect(page).not.toContain("<button");
	});

	test("on the page of the vote nothing links to it", () => {
		const page = html(
			<ReviewActions
				admin
				detail={DETAIL}
				onChanged={nothing}
				onSaved={nothing}
				own={false}
				voteHere
			/>
		);
		expect(page).not.toContain(VOTE_LINK);
		expect(page).toContain("Set where it plays");
	});

	test("a decided mission has words instead of buttons", () => {
		for (const result of [
			"accepted",
			"changes",
			"closed",
			"closed_mod",
		] as const) {
			const page = actions(true, { result });
			expect(page).toContain(DECIDED_TEXT[result]);
			expect(page).not.toContain("<button");
		}
	});
});

describe("SubmissionRow", () => {
	test("opens the mission and names its status", () => {
		const page = html(<SubmissionRow row={DETAIL} />);
		expect(page).toContain(`href="/admin/mission-submissions/${DETAIL.id}"`);
		expect(page).toContain("Pending");
		expect(page).not.toMatch(VERSION);
	});

	test("only a decided mission has a button to its page (#2002)", () => {
		const open = `aria-label="Open ${DETAIL.title}"`;
		expect(html(<SubmissionRow row={DETAIL} />)).not.toContain(open);
		expect(
			html(<SubmissionRow row={{ ...DETAIL, result: "accepted" }} />)
		).toContain(open);
	});

	test("marks a new version, rafmod and a test", () => {
		const page = html(
			<SubmissionRow
				row={{
					...DETAIL,
					needsRafmod: true,
					tests: [{ at: "2026-07-02T12:00:00.000Z", serverId: "a" }],
					version: 3,
				}}
			/>
		);
		expect(page).toMatch(VERSION_3);
		expect(page).toContain("Needs rafmod");
		expect(page).toContain("Tested");
	});
});
