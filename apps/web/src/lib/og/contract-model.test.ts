/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";
import { qualityColor } from "@hype/contracts/items";
import type { PlayerContractDetail } from "@hype/contracts/player-contracts";

mock.module("@/env", () => ({
	ENV: { NEXT_PUBLIC_APP_URL: "https://titan.tf" },
}));

const { contractCard, contractDescription } = await import("./contract-model");

const TASK = {
	classes: ["scout"],
	code: "kill",
	gamemodes: [],
	goal: 10,
	killTypes: [],
	label: "",
	maps: [],
	mapTypes: [],
	name: "Task 1",
	serverNames: [],
	servers: [],
	teams: [],
	weaponGroups: [],
	weapons: [],
};
const LIVE = {
	author: {
		avatar: "https://avatars.steamstatic.com/a.jpg",
		name: "Heavy",
		steamId: "1",
	},
	description: "Bring a scattergun.",
	id: "65a1b2c3d4e5f60718293a4b",
	itemRewards: [],
	name: "Fast feet",
	rewardCents: 2000,
	runLimitHours: 24,
	slots: 5,
	slotsLeft: 3,
	status: "live",
	tasks: [TASK, TASK, TASK],
} as unknown as PlayerContractDetail;

describe("contractCard", () => {
	test("a live one shows its reward, slots, time and first task", () => {
		const card = contractCard(LIVE);
		expect(card).toMatchObject({
			alt: "Fast feet, a workshop contract by Heavy that pays $20 credits, on titan.tf.",
			art: {
				caption: "$20 credits",
				kind: "avatar",
				src: LIVE.author.avatar,
			},
			facts: [
				{ label: "Reward", value: "$20" },
				{ label: "Slots left", value: "3 of 5" },
				{ label: "Time per run", value: "1 day" },
			],
			person: { avatar: LIVE.author.avatar, name: "Heavy" },
			title: "Fast feet",
		});
		expect(card?.text).toStartWith("Get 10 ");
		expect(card?.text).toEndWith(" as Scout on any map, and 2 more tasks.");
	});

	test("an ended one says so and counts no slots", () => {
		const card = contractCard({ ...LIVE, status: "ended", tasks: [] });
		expect(card?.text).toBe("Ended.");
		expect(card?.facts?.map(({ label }) => label)).toEqual([
			"Reward",
			"Time per run",
		]);
	});

	test("item rewards are the picture, and no $0 is shown", () => {
		const card = contractCard({
			...LIVE,
			itemRewards: [
				{
					image: "/assets/images/items/hat.png",
					label: "2 Rare Party Hats",
					quality: "Rare",
				},
			] as unknown as PlayerContractDetail["itemRewards"],
			rewardCents: 0,
		});
		expect(card?.art).toEqual({
			items: [
				{ color: qualityColor("Rare"), src: "/assets/images/items/hat.png" },
			],
			kind: "items",
		});
		expect(card?.alt).toContain("pays 2 Rare Party Hats");
		expect(card?.facts?.map(({ label }) => label)).toEqual([
			"Slots left",
			"Time per run",
		]);
	});

	test("one that waits or was turned down has no card", () => {
		const hidden: PlayerContractDetail["status"][] = [
			"cancelled",
			"pending",
			"rejected",
			"taken_down",
		];
		for (const status of hidden) {
			expect(contractCard({ ...LIVE, status })).toBeNull();
		}
	});
});

describe("contractDescription", () => {
	test("leads with the reward and the task, then the slots", () => {
		const text = contractDescription(LIVE);
		expect(text).toStartWith(
			"Workshop contract by Heavy paying $20 credits: Get 10 "
		);
		expect(text).toEndWith(
			"and 2 more tasks. 3 of 5 slots left. Bring a scattergun."
		);
		expect(contractDescription({ ...LIVE, status: "ended", tasks: [] })).toBe(
			"Workshop contract by Heavy paying $20 credits. Ended. Bring a scattergun."
		);
	});
});
