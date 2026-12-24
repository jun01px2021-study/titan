/// <reference types="bun" />
// The Guild tab (#1655): the week in three numbers, and for a player without a
// guild always a way to one.
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { PickAction } from "./guild-picks";
import { NoGuildTab } from "./guild-tab";
import { GuildWeekTotals, weekTotals } from "./guild-week-totals";
import { sampleHub } from "./sample-hub";

const TRACK_RE = />(Track|Tracked)</u;

const html = (invites: number) =>
	renderToStaticMarkup(<NoGuildTab invites={invites} />);

describe("the Guild tab without a guild", () => {
	test("links to the guilds that take members", () => {
		expect(html(0)).toContain('href="/guilds/discover"');
		expect(html(0)).not.toContain("invite");
	});

	test("shows open invites first", () => {
		expect(html(1)).toContain("See your guild invite<");
		expect(html(3)).toContain("See your 3 guild invites");
		expect(html(3).indexOf('href="/guilds"')).toBeLessThan(
			html(3).indexOf('href="/guilds/discover"')
		);
	});
});

const pick = {
	cap: 400,
	category: "job" as const,
	completed: false,
	contractId: "a",
	contributors: 1,
	description: "",
	goal: 2000,
	medal: null,
	mine: { counted: 400, raw: 650 },
	minimum: 40,
	name: "Hold the line",
	pickedAt: "2026-12-21T00:00:00.000Z",
	pickedBy: null,
	pinned: false,
	progress: 900,
	qualified: 1,
	tasks: [],
	top: [],
};

const NOW = Date.UTC(2026, 10, 30, 15, 0, 0);
const nothing = () => undefined;
const actions = {
	onClaim: nothing,
	onDrop: nothing,
	onPin: nothing,
	onReport: nothing,
	onTake: () => Promise.resolve(null),
	pending: [],
};

/** The buttons of the pick `id`, with the sample's contract of that id. */
const buttons = (state: Parameters<typeof sampleHub>[1], id: string) => {
	const hub = sampleHub(NOW, state);
	return renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<PickAction
				actions={actions}
				contractId="pick"
				hub={{
					...hub,
					contracts: hub.contracts.map((c) =>
						c.id === id ? { ...c, guildContractId: "pick" } : c
					),
				}}
				nowMs={NOW}
			/>
		</QueryClientProvider>
	);
};

describe("what the player can do with a pick", () => {
	test("take it, for as long as the guild has it picked", () => {
		const card = buttons("none", "job-night");
		expect(card).toContain("Take contract");
		expect(card).toContain("Your guild&#x27;s pick for");
		expect(card).not.toContain("On the Contract market for");
	});

	test("track it or give it up while it runs, and claim it when done", () => {
		const running = buttons("taken", "job-cart");
		expect(running).toContain("Giving up?");
		expect(running).toMatch(TRACK_RE);
		expect(buttons("ready", "job-medic")).toContain("Claim Reward");
	});

	test("with every place taken, it says so instead of the button", () => {
		expect(buttons("taken", "job-night")).toContain("Take contract");
		const card = buttons("three", "job-night");
		expect(card).toContain("All 3 of your contract places are taken.");
		expect(card).not.toContain("Take contract");
	});

	test("nothing for a contract the hub does not have", () => {
		expect(buttons("none", "not there")).toBe("");
	});
});

describe("the week in three numbers", () => {
	test("adds up the picks, with the viewer's part stopped at the cap", () => {
		expect(
			weekTotals({
				contracts: [
					pick,
					{ ...pick, completed: true, mine: null, progress: 2100 },
				],
			})
		).toEqual({ cap: 800, goal: 4000, mine: 400, points: 3000, reached: 1 });
	});

	test("shows nothing before the first pick", () => {
		const week = {
			canManage: false,
			contracts: [],
			picksMax: 3,
			weekEnd: "2026-12-28T00:00:00.000Z",
			weekStart: "2026-12-21T00:00:00.000Z",
		};
		expect(renderToStaticMarkup(<GuildWeekTotals week={week} />)).toBe("");
	});
});
