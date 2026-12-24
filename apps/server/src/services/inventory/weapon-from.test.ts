// Where a kept weapon dropped (#1652): the names players read, and no file
// name of a map or a mission without a page.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/weapon-from.test.ts
import { beforeEach, describe, expect, test } from "bun:test";

import { MapEntryModel } from "@hype/db";

import { clearCache } from "../stats/cache";
import { setupInventoryDatabase } from "./inventory.fixtures";
import {
	mapView,
	type StoredFrom,
	weaponFrom,
	weaponsFrom,
} from "./weapon-from";

setupInventoryDatabase();

const STORED: StoredFrom = {
	carrier: "Giant Soldier",
	map: "mvm_coaltown",
	mission: "mvm_coaltown_advanced",
	serverName: "MvM #1",
	wave: 4,
};

beforeEach(async () => {
	await MapEntryModel.deleteMany({});
	await MapEntryModel.create({
		name: "mvm_coaltown",
		titleOverride: "Coal Town",
	});
	clearCache();
});

describe("where a kept weapon dropped", () => {
	test("has the names and the pages of its map and mission", async () => {
		expect(await weaponFrom(STORED)).toEqual({
			carrier: "Giant Soldier",
			map: { name: "mvm_coaltown", picture: null, title: "Coal Town" },
			mission: { id: "mvm_coaltown_advanced", name: "Ctrl+Alt+Destruction" },
			server: "MvM #1",
			wave: 4,
		});
	});

	test("a map's own mission has its own name", async () => {
		const from = await weaponFrom({ ...STORED, mission: "mvm_coaltown.pop" });
		expect(from?.mission).toEqual({ id: "mvm_coaltown", name: "Crash Course" });
	});

	test("never tells the file name of a map or mission without a page", async () => {
		const from = await weaponFrom({
			map: "workshop/mvm_secret_valley_b2.ugc123456",
			mission: "mvm_secret_valley_b2_adv_night_shift",
		});
		expect(from).toEqual({
			carrier: null,
			map: { name: null, picture: null, title: "Secret Valley" },
			mission: { id: null, name: "Night Shift" },
			server: null,
			wave: null,
		});
		expect(JSON.stringify(from)).not.toContain("_");
	});

	test("a mission sent by its title keeps it, one without a name is left out", async () => {
		const missionOf = async (mission: string | null) =>
			(await weaponFrom({ map: "mvm_secret_valley", mission }))?.mission;
		expect(await missionOf("Adv Android Annihilation")).toEqual({
			id: null,
			name: "Adv Android Annihilation",
		});
		const none = ["mvm_secret_valley", " ", "", null];
		expect(await Promise.all(none.map(missionOf))).toEqual(
			none.map(() => null)
		);
	});

	test("a robot without a name of its own has none", async () => {
		const carriers = ["", "  ", "TFBot", "#TF_MVM_Tank", null];
		const list = await weaponsFrom(
			carriers.map((carrier) => ({ ...STORED, carrier }))
		);
		expect(list.map((from) => from?.carrier)).toEqual(carriers.map(() => null));
	});

	test("many at once keep their order; one kept before has nothing", async () => {
		const list = await weaponsFrom([null, STORED, undefined]);
		expect(list.map((from) => from?.map.title)).toEqual([
			undefined,
			"Coal Town",
			undefined,
		]);
	});

	test("a map no list knows is still readable", async () => {
		expect((await mapView("SlideRace")).title).toBe("SlideRace");
		expect((await mapView("workshop/1")).title).toBe("Workshop map 1");
		expect((await mapView("surf")).title).toBe("Surf");
	});
});
