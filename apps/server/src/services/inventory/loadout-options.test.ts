// The loadout picker's answer keeps every colour of a name tag (#1534): the
// name is plain for reading and searching, `colouredName` draws the previews.
import { expect, setDefaultTimeout, test } from "bun:test";
import { runsOfTag, tagFromItem } from "@hype/contracts/name-tags";

import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { loadoutOptions } from "./loadout";
import { grantItems } from "./testing";

setDefaultTimeout(60_000);
setupInventoryDatabase();

test("a multi-colour name tag reaches the preview with every colour", async () => {
	const owner = currentOwner();
	const tag = await makeItem({
		function: "FFFFFF",
		name: "Name Tag: #5773f1B#6073efl#6a74eea#7374ecc#7c74eak #8575e9K#8e75e7n#9875e5i#a176e4g#aa76e2h#b476e0t",
		type: "Name Tag",
	});
	await grantItems(owner, tag._id);

	const [option] = await loadoutOptions(owner.userId, "Name Tag");
	if (!option) {
		throw new Error("the tag is not offered");
	}
	expect(option.name).toBe("Name Tag: Black Knight");
	const runs = runsOfTag(tagFromItem(option));
	expect(runs.map((run) => run.text).join("")).toBe("Black Knight");
	expect(runs.map((run) => run.color)).toEqual([
		"5773f1",
		"6073ef",
		"6a74ee",
		"7374ec",
		"7c74ea",
		"8575e9",
		"8e75e7",
		"9875e5",
		"a176e4",
		"aa76e2",
		"b476e0",
	]);
});
