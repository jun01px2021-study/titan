import { describe, expect, test } from "bun:test";

import { mapThenMission, missionWithMap } from "./mission-name";

describe("a mission named with its map", () => {
	test("has both names", () => {
		const mission = { map: "mvm_decoy", name: "Doe's Drill" };
		expect(mapThenMission(mission)).toBe("Decoy: Doe's Drill");
		expect(missionWithMap(mission)).toBe("Doe's Drill (Decoy)");
	});

	test("is written once when it is the map's own", () => {
		const mission = { map: "mvm_hellburg", name: "Hellburg" };
		expect(mapThenMission(mission)).toBe("Hellburg");
		expect(missionWithMap(mission)).toBe("Hellburg");
	});
});
