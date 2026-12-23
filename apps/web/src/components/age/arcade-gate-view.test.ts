import { describe, expect, test } from "bun:test";

import { arcadeGateView, arcadeLandingView } from "./arcade-gate-view";

const player = (bracket: string | null) =>
	({ age: { bracket } }) as NonNullable<Parameters<typeof arcadeGateView>[0]>;

describe("18+ gate of the games of chance", () => {
	test("signed out or still loading: the page shows", () => {
		expect(arcadeGateView(null, "/arcade/jackpot")).toBe("page");
		expect(arcadeGateView(null, "/arcade/jackpot/fair")).toBe("page");
		expect(arcadeGateView(undefined, "/arcade/jackpot")).toBe("page");
	});

	test("signed in without the 18+ answer: the question instead of the page", () => {
		expect(arcadeGateView(player(null), "/arcade/jackpot")).toBe("question");
		expect(arcadeGateView(player("16plus"), "/arcade/coinflips")).toBe(
			"question"
		);
		expect(arcadeGateView({}, "/arcade/lottery")).toBe("question");
	});

	test("the provably fair pages stay readable", () => {
		expect(arcadeGateView(player(null), "/arcade/lottery/fair")).toBe("page");
	});

	test("18+ sees the page, under 18 sees nothing", () => {
		expect(arcadeGateView(player("18plus"), "/arcade/jackpot")).toBe("page");
		expect(arcadeGateView(player("under18"), "/arcade/jackpot")).toBe(
			"nothing"
		);
	});
});

describe("the Arcade landing", () => {
	test("is open to everyone and asks only who has not answered (#1753)", () => {
		expect(arcadeLandingView(null)).toBe("sign-in");
		expect(arcadeLandingView(player(null))).toBe("question");
		expect(arcadeLandingView(player("16plus"))).toBe("question");
		expect(arcadeLandingView(player("18plus"))).toBe("all");
		expect(arcadeLandingView(player("under18"))).toBe("open-games");
	});
});
