/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { ThreadDetail } from "@hype/contracts/forum";
import type { ItemHistory } from "@hype/contracts/item-history";

import type { ServerDetailResponse } from "@/components/servers/server-detail";

import { itemCard, serverCard, threadCard } from "./models";

describe("itemCard", () => {
	const history = {
		item: {
			id: "chest",
			image: "/assets/images/items/miscellaneous/chest.png",
			name: "Chest",
			quality: "epic",
			type: "Miscellaneous",
		},
		serial: 8_482_087,
		stats: { owners: 1 },
	} as unknown as ItemHistory;

	test("names the copy with its quality colour, serial and owners", () => {
		const card = itemCard(history);
		expect(card).toMatchObject({
			image: "/assets/images/items/miscellaneous/chest.png",
			name: "Chest",
			owners: "1 owner",
			quality: "Epic",
			serial: "#8,482,087",
			type: "Miscellaneous",
		});
		expect(card.qualityColor).toStartWith("rgb(");
		expect(card.alt).toBe(
			"Epic Chest #8,482,087 on titan.tf: Miscellaneous, 1 owner"
		);
	});

	test("strips colour codes from the name", () => {
		const card = itemCard({
			...history,
			item: { ...history.item, name: "#ff0000Red Chest" },
		} as ItemHistory);
		expect(card.name).toBe("Red Chest");
	});

	test("says the level and the Unusual effect of the copy (#1621)", () => {
		const card = itemCard({
			...history,
			details: { level: 42, unusual: "Burning Flames" },
			item: { ...history.item, name: "Champion", type: "Player Title" },
		} as unknown as ItemHistory);
		expect(card).toMatchObject({
			effect: "Unusual Effect: Burning Flames",
			name: "Unusual Champion",
			type: "Level 42 Title",
		});
		expect(card.alt).toBe(
			"Unusual Epic Champion #8,482,087 on titan.tf: Level 42 Title, Unusual Effect: Burning Flames, 1 owner"
		);
	});

	test("names whose head a Bounty Head is", () => {
		const card = itemCard({
			...history,
			head: { victim: { name: "Taxi Driver", steamId: "1" } },
			item: { ...history.item, name: "Bounty Head", type: "Bounty Head" },
		} as unknown as ItemHistory);
		expect(card.name).toBe("The head of Taxi Driver");
	});
});

describe("threadCard", () => {
	const detail = (tags: { color: string; id: string; name: string }[]) =>
		({
			thread: {
				author: { avatar: "", name: "pooplock" },
				comments: 2,
				deleted: 0,
				tags,
				title: "i just want the 20 gems",
			},
		}) as unknown as ThreadDetail;

	test("takes the first tag as the category", () => {
		const card = threadCard(
			detail([{ color: "B09EBD", id: "t1", name: "General" }])
		);
		expect(card.category).toEqual({ color: "#b09ebd", name: "General" });
		expect(card.author).toEqual({ avatar: null, name: "pooplock" });
		expect(card.replies).toBe("2 replies");
		expect(card.alt).toBe(
			'"i just want the 20 gems" by pooplock in General on the titan.tf forum, 2 replies'
		);
	});

	test("has no category without tags", () => {
		const card = threadCard(detail([]));
		expect(card.category).toBeNull();
		expect(card.alt).toBe(
			'"i just want the 20 gems" by pooplock on the titan.tf forum, 2 replies'
		);
	});
});

describe("serverCard", () => {
	const detail = (live: boolean) =>
		({
			server: {
				address: "1.2.3.4:27015",
				alias: "titan.tf HK | x1000",
				countryId: "HK",
				live,
				region: "SEA",
				state: live
					? {
							hostname: "x1000",
							map: "cp_orange_transport_alpha3",
							mapName: "Orange Transport Alpha3",
							players: 8,
							slots: 24,
						}
					: null,
				tags: [],
			},
			stats: {},
		}) as unknown as ServerDetailResponse;

	test("shows the map, players and where the server is", () => {
		const thumb =
			"https://media.titan.tf/maps/cp_orange_transport_alpha3/x/menu.webp";
		const card = serverCard(detail(true), thumb);
		expect(card).toMatchObject({
			cover: thumb,
			live: true,
			map: "Orange Transport Alpha3",
			name: "x1000",
			players: 8,
			region: "SEA, Hong Kong",
			slots: 24,
		});
		expect(card.alt).toBe(
			"x1000, a Team Fortress 2 server on titan.tf: Orange Transport Alpha3, 8/24 players, SEA, Hong Kong"
		);
	});

	test("an offline server says so and still has a cover", () => {
		const card = serverCard(detail(false));
		expect(card.live).toBe(false);
		expect(card.map).toBeNull();
		// The saved name without the network and region in front (cleanServerName).
		expect(card.name).toBe("x1000");
		expect(card.cover).toStartWith("/");
		expect(card.modeCover).toBe("/servers/covers/classic.webp");
		expect(card.alt).toBe(
			"x1000, a Team Fortress 2 server on titan.tf: offline, SEA, Hong Kong"
		);
	});
});
