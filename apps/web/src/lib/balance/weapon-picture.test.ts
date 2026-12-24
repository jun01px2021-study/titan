import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { balanceBase } from "@hype/contracts/balance/base";
import { BALANCE_LIST_IDS, isTextList } from "@hype/contracts/balance/lists";

import { weaponPicture } from "./weapon-picture";

const PUBLIC = join(import.meta.dir, "../../../public");

for (const list of BALANCE_LIST_IDS.filter((id) => !isTextList(id))) {
	test(`${list}: every weapon has a picture (\`bun run balance:pictures\`)`, () => {
		const without = balanceBase(list)
			.filter(({ id }) => weaponPicture(id) === null)
			.map(({ id, name }) => `${name} (${id})`);
		expect(without).toEqual([]);
	});
}

test("a weapon class has the picture of its stock weapon", () => {
	expect(weaponPicture("tf_weapon_bat")).toEqual({
		icon: "backpack/weapons/c_models/c_bat",
	});
	expect(weaponPicture("tf_weapon_nothing")).toBeNull();
});

test("the grappling hook's own picture is in public/", () => {
	const picture = weaponPicture("1152");
	expect(picture && "src" in picture).toBe(true);
	expect(
		existsSync(join(PUBLIC, picture && "src" in picture ? picture.src : "none"))
	).toBe(true);
});
