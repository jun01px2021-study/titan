/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { ReferralInvite } from "@hype/contracts/referrals";

import { playerInviteCard } from "./player-invite-model";

const invite = (name: string): Pick<ReferralInvite, "player" | "rules"> => ({
	player: {
		avatar: "https://avatars.steamstatic.com/a_full.jpg",
		legacyId: 12,
		level: 30,
		name,
		nameColor: "",
		steamId: "",
		userId: "",
		username: name,
	},
	rules: {
		claimWindowMs: 604_800_000,
		maxPaidPer30Days: 5,
		maxPaidTotal: 25,
		minLevel: 5,
		minPlaySeconds: 7200,
		qualifyDays: 30,
		rewardGems: 5000,
	},
});

describe("the share card of a player's invite link", () => {
	test("names the friend and what both sides get", () => {
		const card = playerInviteCard(invite("Vex"));
		expect(card.title).toBe("Play with Vex");
		expect(card.alt).toBe(
			"Play with Vex on titan.tf: 5,000 gems for each of you"
		);
		expect(card.facts?.map(({ value }) => value)).toEqual(["5,000", "5,000"]);
		expect(card.art).toEqual({
			kind: "avatar",
			src: "https://avatars.steamstatic.com/a_full.jpg",
		});
	});

	test("a player without a name still has a title", () => {
		expect(playerInviteCard(invite("")).title).toBe("Play with a Titan player");
	});
});
