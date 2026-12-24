/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { buildGrant, buildPromo, randomCode, rewardWords } from "./grant-rules";

const ID = "76561197960287930";
const NOW = new Date(2026, 11, 19, 12, 0, 0);

const CODE_SHAPE = /^TITAN-[A-Z2-9]{6}$/;

describe("grants for one player", () => {
	test("no player, no grant", () => {
		expect(buildGrant("gems", { amount: "400", paid: "" }, null)).toEqual({
			invalid: "Choose a player first",
		});
	});

	test("gems and giveaway gems", () => {
		expect(buildGrant("gems", { amount: "400", paid: "" }, ID)).toEqual({
			body: { amount: 400, giveaway: false, steamId: ID },
			change: { gems: 400 },
			what: "400 gems",
		});
		expect(buildGrant("giveaway", { amount: "1", paid: "" }, ID)).toMatchObject(
			{ body: { amount: 1, giveaway: true }, what: "1 gem (giveaway)" }
		);
		expect(buildGrant("gems", { amount: "0", paid: "" }, ID)).toHaveProperty(
			"invalid"
		);
		expect(buildGrant("gems", { amount: "1.5", paid: "" }, ID)).toHaveProperty(
			"invalid"
		);
	});

	test("credits are typed in dollars and sent in cents", () => {
		expect(buildGrant("credits", { amount: "2.50", paid: "" }, ID)).toEqual({
			body: { amountCents: 250, steamId: ID },
			change: { credits: 250 },
			what: "$2.50 credits",
		});
		expect(buildGrant("credits", { amount: "0", paid: "" }, ID)).toHaveProperty(
			"invalid"
		);
	});

	test("Titan+ needs months and what they paid (0 = free)", () => {
		expect(buildGrant("plus", { amount: "3", paid: "6.87" }, ID)).toEqual({
			body: { amountCents: 687, currency: "SGD", months: 3, steamId: ID },
			change: { plusMonths: 3 },
			what: "3 months of Titan+ (paid SG$6.87)",
		});
		expect(buildGrant("plus", { amount: "1", paid: "0" }, ID)).toMatchObject({
			what: "1 month of Titan+ (free)",
		});
		expect(buildGrant("plus", { amount: "1", paid: "" }, ID)).toHaveProperty(
			"invalid"
		);
	});
});

describe("promo codes", () => {
	const base = {
		audience: "everyone" as const,
		awayDays: "",
		code: "WINTER-26",
		comments: "  Xmas stream ",
		rewardAmount: "400",
		rewardType: "gems" as const,
		uses: "100",
		validity: "1w" as const,
	};

	test("a structured reward, seconds from the duration, trimmed note", () => {
		expect(buildPromo(base, NOW)).toEqual({
			body: {
				awayDays: 0,
				code: "WINTER-26",
				comments: "Xmas stream",
				reward: { amount: 400, type: "gems" },
				uses: 100,
				validSeconds: 604_800,
			},
			change: {},
			what: "WINTER-26: 400 gems, 100 uses",
		});
	});

	test("credits rewards in cents; unlimited uses; never ends", () => {
		expect(
			buildPromo(
				{
					...base,
					rewardAmount: "10",
					rewardType: "credits",
					uses: "0",
					validity: "never",
				},
				NOW
			)
		).toMatchObject({
			body: {
				reward: { amount: 1000, type: "credits" },
				uses: 0,
				validSeconds: 0,
			},
			what: "WINTER-26: $10.00 credits, unlimited uses",
		});
	});

	test("a comeback code needs the days away, within the limits", () => {
		const comeback = { ...base, audience: "returning" as const };
		expect(buildPromo({ ...comeback, awayDays: "60" }, NOW)).toMatchObject({
			body: { awayDays: 60 },
			what: "WINTER-26: 400 gems, 100 uses, for players away 60 days or more",
		});
		for (const awayDays of ["", "0", "29", "3651", "soon"]) {
			expect(buildPromo({ ...comeback, awayDays }, NOW)).toHaveProperty(
				"invalid"
			);
		}
		// A number left in the box does not limit a code for everyone.
		expect(buildPromo({ ...base, awayDays: "60" }, NOW)).toMatchObject({
			body: { awayDays: 0 },
		});
	});

	test("bad codes, amounts and past dates are named", () => {
		expect(buildPromo({ ...base, code: "a b" }, NOW)).toHaveProperty("invalid");
		expect(buildPromo({ ...base, rewardAmount: "" }, NOW)).toHaveProperty(
			"invalid"
		);
		expect(
			buildPromo({ ...base, validity: "date:2026-12-01" }, NOW)
		).toHaveProperty("invalid");
		expect(buildPromo({ ...base, uses: "" }, NOW)).toHaveProperty("invalid");
	});

	test("reward words and random codes", () => {
		expect(rewardWords("plus", 1)).toBe("1 month of Titan+");
		expect(rewardWords("gems", 2500)).toBe("2,500 gems");
		expect(randomCode(() => 0)).toBe("TITAN-AAAAAA");
		expect(randomCode()).toMatch(CODE_SHAPE);
	});
});
