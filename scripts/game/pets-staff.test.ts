// The staff pets of @hype/contracts are those of pets.cfg (#2012): the move of
// adopted pets leaves them out. `bun run game:test`.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { STAFF_PET_SPECIES } from "../../packages/contracts/src/pets/staff";

const CONFIG = readFileSync(
	join(
		import.meta.dir,
		"..",
		"..",
		"game/tf/addons/sourcemod/configs/pets.cfg"
	),
	"utf8"
).replaceAll("\r\n", "\n");

const PET_BLOCK = /\n\t"(\d+)"\s*\n\t\{(.*?)\n\t\}/gs;
const ADMIN_FLAG = /\n\t\t"adminflag"\s+"([^"]*)"/;
/** The flag of the old Titan+ pets. */
const PLUS_FLAG = "t";

test("the staff pets are the ones with a staff flag in pets.cfg", () => {
	const staff = [...CONFIG.matchAll(PET_BLOCK)]
		.filter(([, , block]) => {
			const flag = ADMIN_FLAG.exec(block ?? "")?.[1]?.trim() ?? "";
			return flag !== "" && flag !== PLUS_FLAG;
		})
		.map(([, number]) => Number(number));
	expect(staff).toEqual([...STAFF_PET_SPECIES]);
});
