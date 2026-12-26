/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { memoryOf } from "@/components/admin/kit/filter-memory";

import { EVENT_VIEW, eventInput } from "./event-view";

describe("eventInput", () => {
	test("a plain address asks for every event", () => {
		expect(eventInput(EVENT_VIEW)).toEqual({
			flagged: false,
			serverId: null,
			status: null,
			steamId: "",
			type: "",
		});
	});

	test("reads every filter of the address", () => {
		expect(
			eventInput({
				flagged: "1",
				player: "[U:1:246]",
				server: "7",
				status: "rejected",
				"type-q": "items.equip",
			})
		).toEqual({
			flagged: true,
			serverId: "7",
			status: "rejected",
			steamId: "[U:1:246]",
			type: "items.equip",
		});
	});

	test("an empty server or an unknown status filters nothing", () => {
		const input = eventInput({ ...EVENT_VIEW, server: "", status: "gone" });
		expect(input.serverId).toBeNull();
		expect(input.status).toBeNull();
	});
});

test("the two searches are not remembered, the choices are", () => {
	const { choices, linkedBy } = memoryOf("/admin/servers/game-api", EVENT_VIEW);
	expect(Object.keys(choices)).toEqual(["flagged", "server", "status"]);
	expect(linkedBy).toEqual(["player", "type-q"]);
});
