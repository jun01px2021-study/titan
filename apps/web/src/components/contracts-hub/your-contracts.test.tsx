/// <reference types="bun" />
// "Your contracts" over the tabs (#1858): what is in it, in which order, and
// what the page says once every place is taken.
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { placesFull, placesTaken, yourContracts } from "./contract-places";
import { type SampleState, sampleHub } from "./sample-hub";
import { YourContracts } from "./your-contracts";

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
const TAGS_RE = /<[^>]*>/gu;

const html = (state: SampleState) =>
	renderToStaticMarkup(
		<QueryClientProvider client={new QueryClient()}>
			<YourContracts
				actions={actions}
				hub={sampleHub(NOW, state)}
				nowMs={NOW}
			/>
		</QueryClientProvider>
	);
const words = (state: SampleState) => html(state).replace(TAGS_RE, "");

describe("yourContracts", () => {
	test("ready to claim first, then what runs out first", () => {
		const { contracts } = sampleHub(NOW, "busy");
		expect(yourContracts(contracts, NOW).map((c) => c.id)).toEqual([
			"job-medic",
			"side-point",
			"job-night",
			"job-scrap",
			"job-cart",
			"class-giant",
		]);
	});

	test("a finished contract takes no place", () => {
		expect(placesTaken(sampleHub(NOW, "ready").contracts)).toBe(0);
		expect(placesTaken(sampleHub(NOW, "five").contracts)).toBe(5);
	});
});

describe("placesFull", () => {
	test("null while there is room, else what is closest to done", () => {
		expect(placesFull(sampleHub(NOW, "taken"))).toBeNull();
		const full = placesFull(sampleHub(NOW, "three"));
		expect(full).toContain("All 3 of your contract places are taken.");
		expect(full).toContain("Hold the Point is closest to done.");
	});

	test("names none while none has got anywhere", () => {
		const hub = sampleHub(NOW, "three");
		const contracts = hub.contracts.map((c) => ({
			...c,
			score: 0,
			tasks: c.tasks.map((t) => ({ ...t, progress: 0 })),
		}));
		expect(placesFull({ ...hub, contracts })).toBe(
			"All 3 of your contract places are taken. Finish or drop one to take this one."
		);
	});
});

describe("the section", () => {
	test("is not there with nothing taken, or for a visitor", () => {
		expect(html("none")).toBe("");
		expect(html("signed-out")).toBe("");
	});

	test("counts the places and names Titan+ once, only to those without it", () => {
		expect(words("taken")).toContain("1 of 3 places taken");
		expect(html("three").split('href="/plus"')).toHaveLength(2);
		expect(words("three")).toContain("5 with Titan+");
		expect(words("five")).toContain("5 of 5 places taken");
		expect(html("five")).not.toContain('href="/plus"');
	});

	test("each card has its own way out", () => {
		expect(html("five").split("Giving up?")).toHaveLength(6);
		expect(html("ready")).toContain("Claim Reward");
	});
});
