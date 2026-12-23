/// <reference types="bun" />
// The legend hunt's community contract card on the contracts page: the
// rotation's target with its bar and today's orders, never a defeated one,
// the next one before any wakes, nothing once all are done. Every name here
// is made up.
import { describe, expect, test } from "bun:test";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";
import { renderToStaticMarkup } from "react-dom/server";

import { LegendsContractCard } from "./legends-contract-card";

const ENDS = "2026-12-20T12:00:00.000Z";
/** 19 Dec 2026 runs I to VII: at 09:50 UTC it is III's turn (#871). */
const NOW = new Date("2026-12-19T09:50:00.000Z");

const legend = (slot: number, patch: Partial<Legend> = {}): Legend => ({
	art: null,
	beatenAt: null,
	className: "heavy",
	finalBlow: null,
	health: 1_000_000,
	maxHealth: 4_000_000,
	name: `Legend ${slot}`,
	numeral: "I",
	power: "",
	slot,
	status: "asleep",
	team: "red",
	top: [],
	wakesAt: "2026-12-19T12:00:00.000Z",
	weapons: [],
	...patch,
});

const hunt = (legends: Legend[]): LegendsHunt => ({
	allBeaten: false,
	endsAt: "2027-01-01T00:00:00.000Z",
	legends,
	open: true,
	season: 1,
});

const render = (legends: Legend[], now = NOW) =>
	renderToStaticMarkup(<LegendsContractCard hunt={hunt(legends)} now={now} />);

describe("LegendsContractCard", () => {
	test("the awake legend: bar, phase, orders, vote and the fight link", () => {
		const html = render([
			legend(2, { status: "awake" }),
			legend(3, {
				fight: {
					escort: null,
					heals: [],
					orders: [
						{
							code: "robot",
							endsAt: ENDS,
							goal: 100,
							label: "Beat its robot 100 times",
							progress: 38,
							status: "open",
						},
						{
							code: "destroy_tank",
							endsAt: ENDS,
							goal: 400,
							label: "Destroy 400 tanks",
							progress: 480,
							status: "filled",
						},
					],
					phase: "weakPoint",
					phaseLabel: "Weak point",
					phaseText: "Its armour is off.",
					sabotage: null,
					vote: {
						closesAt: ENDS,
						open: true,
						options: [],
						winner: null,
					},
				},
				name: "Front One",
				status: "awake",
			}),
		]);
		expect(html).toContain("Community contract");
		expect(html).toContain("Defeat Front One");
		expect(html).toContain("Weak point");
		expect(html).toContain('title="1,000,000"><span aria-hidden="true">1M');
		expect(html).toContain('title="4,000,000"><span aria-hidden="true">4M');
		expect(html).toContain("Today&#x27;s orders");
		expect(html).toContain("1 of 2 filled");
		expect(html).toContain("Beat its robot 100 times");
		expect(html).toContain("38 of 100");
		expect(html).toContain("Filled");
		expect(html).toContain("Vote open");
		expect(html).toContain("Join the fight");
		expect(html).toContain('href="/return-of-the-legends#legends"');
	});

	test("before any wakes: the next one and when its orders start", () => {
		const html = render([legend(2), legend(1, { name: "First Up" })]);
		expect(html).toContain("First Up wakes next");
		expect(html).toContain("Three orders a day start when First Up wakes");
		expect(html).toContain("See the legends");
		expect(html).not.toContain('role="progressbar"');
	});

	test("a defeated legend has no turn: the next one standing (#1614)", () => {
		const html = render(
			[
				legend(3, {
					beatenAt: "2026-12-22T20:54:58.000Z",
					name: "Gone Three",
					status: "beaten",
				}),
				legend(4, { name: "Next Four", status: "awake" }),
			],
			new Date("2026-12-25T09:50:00.000Z")
		);
		expect(html).toContain("Defeat Next Four");
		expect(html).toContain('role="progressbar"');
		expect(html).not.toContain("Gone Three");
	});

	test("nothing once every legend is beaten or got away", () => {
		const html = render([
			legend(1, { status: "beaten" }),
			legend(2, { status: "escaped" }),
		]);
		expect(html).toBe("");
	});
});
