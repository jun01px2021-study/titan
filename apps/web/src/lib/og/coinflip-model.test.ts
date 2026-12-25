/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { CoinflipDetail } from "@hype/contracts/coinflip";

import { coinflipCard, coinflipNumber, coinflipSeo } from "./coinflip-model";

const player = (userId: string, name: string) => ({
	avatar: `https://avatars.steamstatic.com/${userId}.jpg`,
	name,
	nameColor: "",
	steamId: userId,
	userId,
});
const item = (id: string, price: number) => ({
	description: "",
	id,
	image: "images/items/name_tag.png",
	name: "Name Tag",
	price,
	quality: "Mythic",
});
const HOST = player("a", "<#ff0000>Scout");
const GUEST = player("b", "Heavy");

const OPEN: CoinflipDetail = {
	coins: 12_000,
	commentCount: 0,
	createdAt: "2026-12-20T10:00:00.000Z",
	ended: false,
	endedAt: null,
	hash: "",
	host: HOST,
	hostItems: [],
	hostSide: 1,
	hostSum: 0,
	id: "c",
	number: 12,
	participant: null,
	participantItems: [],
	participantSide: 2,
	participantSum: 0,
	publicSeed: "",
	serverSeed: null,
	total: 0,
	winner: null,
	winningSide: null,
};
const FLIPPED: CoinflipDetail = {
	...OPEN,
	ended: true,
	endedAt: "2026-12-20T11:00:00.000Z",
	participant: GUEST,
	winner: GUEST,
	winningSide: 2,
};
/** From before Lucky Coins. */
const ITEM_GAME: CoinflipDetail = {
	...FLIPPED,
	coins: 0,
	hostItems: [item("1", 10_000)],
	hostSum: 10_000,
	participantItems: [item("2", 6000), item("3", 4000)],
	participantSum: 10_000,
	total: 20_000,
};

describe("coinflipCard", () => {
	test("an open one shows the stake and an open seat", () => {
		const card = coinflipCard(OPEN);
		expect(card).toMatchObject({
			facts: [{ label: "Open side", value: "Blue" }],
			text: "Open to join. Scout put in 12,000 Lucky Coins. The winner gets all 24,000 Lucky Coins.",
			title: "Coinflip #12",
		});
		expect(card?.art).toEqual({
			kind: "versus",
			sides: [
				{
					avatar: HOST.avatar,
					items: [],
					name: "Scout",
					note: "12,000 Lucky Coins",
					won: false,
				},
				{ avatar: null, name: null, note: "12,000 Lucky Coins" },
			],
		});
	});

	test("a flipped one marks the winner", () => {
		const card = coinflipCard(FLIPPED);
		expect(card?.text).toBe(
			"Heavy won against Scout and got all 24,000 Lucky Coins."
		);
		expect(card?.facts).toEqual([{ label: "Winning side", value: "Blue" }]);
		expect(card?.art).toMatchObject({
			sides: [
				{ name: "Scout", won: false },
				{ name: "Heavy", note: "12,000 Lucky Coins", won: true },
			],
		});
	});

	test("an old item game shows the items", () => {
		const card = coinflipCard(ITEM_GAME);
		expect(card?.text).toBe(
			"Heavy won against Scout. Both sides together put in 3 items worth $200.00."
		);
		expect(card?.art).toMatchObject({
			sides: [
				{
					items: [
						{
							color: "rgb(255 215 0)",
							src: "/assets/images/items/name_tag.png",
						},
					],
					note: "1 item, $100.00",
				},
				{ note: "2 items, $100.00" },
			],
		});
	});

	test("a cancelled one has no card and stays out of search", () => {
		const cancelled = { ...OPEN, ended: true };
		expect(coinflipCard(cancelled)).toBeNull();
		expect(coinflipSeo(cancelled).noindex).toBe(true);
	});

	test("an old item game nobody can join any more has no card", () => {
		const stuck = { ...OPEN, coins: 0 };
		expect(coinflipCard(stuck)).toBeNull();
		expect(coinflipSeo(stuck).noindex).toBe(true);
	});
});

describe("coinflipSeo", () => {
	test("the title follows the state", () => {
		expect(coinflipSeo(OPEN).title).toBe(
			"Coinflip #12: open for 12,000 Lucky Coins"
		);
		expect(coinflipSeo(FLIPPED).title).toBe("Coinflip #12: Heavy beat Scout");
	});

	test("a player who is not known is not named", () => {
		const gone = { ...FLIPPED, host: player("a", "Unknown player") };
		expect(coinflipSeo(gone).title).toBe("Coinflip #12");
		expect(coinflipSeo(gone).description).toStartWith(
			"Heavy won against another player and got all 24,000 Lucky Coins."
		);
	});
});

test("coinflipNumber takes whole numbers above 0", () => {
	expect(coinflipNumber("12")).toBe(12);
	for (const bad of [undefined, "", "0", "-1", "1.5", "history"]) {
		expect(coinflipNumber(bad)).toBeNull();
	}
});
