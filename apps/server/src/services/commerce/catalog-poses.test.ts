// The shop's Poses (#1968): one kind for what is stored as three.
// Requires the local replica set: bun test apps/server/src/services/commerce
import { describe, expect, test } from "bun:test";

import { listCatalog } from "./catalog";
import { makeItem, setupTestDb } from "./test-helpers";

setupTestDb("catalog-poses");

const probe = (name: string, id: string) =>
	makeItem({ function: `Site_Wardrobe:${id}`, name, type: "Site Look" });

const find = async (kind: "moving" | "pose" | "stance" | "still") => {
	const { items } = await listCatalog({
		category: "Site Look",
		kind,
		limit: 10,
		order: 1,
		page: 1,
		search: "Poseprobe",
	});
	return items.map((item) => item.name.replace("Poseprobe ", "")).sort();
};

describe("the kinds of pose in the shop's list", () => {
	test("Poses has all, Still and Moving their own", async () => {
		await probe("Poseprobe Winner", "stance-1");
		await probe("Poseprobe Snap", "avatar-solo-snap");
		// Looks the same as another pose, so it is not sold any more.
		await probe("Poseprobe Laugh", "avatar-laugh");
		await probe("Poseprobe Kazotsky", "taunt-kazotsky");
		await probe("Poseprobe Flames", "unusual-burning-flames");
		expect(await find("pose")).toEqual(["Kazotsky", "Snap", "Winner"]);
		expect(await find("moving")).toEqual(["Kazotsky", "Snap"]);
		expect(await find("still")).toEqual(["Winner"]);
		// Old links ask for a stored kind.
		expect(await find("stance")).toEqual(["Winner"]);
	});
});
