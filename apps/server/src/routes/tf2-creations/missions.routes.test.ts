// HTTP checks of saved MvM missions (/api/tf2/creations/missions, #919): the
// same routes as loadouts over the mission contract. A mission keeps its .pop
// text as written, list rows leave the text out, a private one is its
// owner's alone, and another player copies one to edit it.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	MISSION_POP_MAX_LENGTH,
	type MissionCreation,
} from "@hype/contracts/tf2-creations/mission";

import {
	call,
	clearCreations,
	expectError,
	makeUser,
	ok,
	registerCreationsSuite,
	type SessionUser,
} from "./testing/kit";

registerCreationsSuite();

beforeEach(clearCreations);

type Detail = MissionCreation["Detail"];
type Page = MissionCreation["Page"];
type Payload = MissionCreation["Payload"];

const KIND = "missions";

const POP = [
	"#base robot_giant.pop",
	"#base robot_standard.pop",
	"",
	"WaveSchedule",
	"{",
	"\tStartingCurrency 400",
	"\tWave",
	"\t{",
	"\t\tWaveSpawn",
	"\t\t{",
	"\t\t\tWhere spawnbot",
	"\t\t\tTotalCount 16",
	"\t\t\tTFBot",
	"\t\t\t{",
	"\t\t\t\tClass Scout",
	'\t\t\t\tItem "The Holy Mackerel"',
	"\t\t\t}",
	"\t\t}",
	"\t}",
	"}",
	"",
].join("\n");

const PAYLOAD: Payload = {
	map: "mvm_decoy",
	needsRafmod: false,
	pop: POP,
	schemaVersion: 1,
	waves: 1,
};

async function saveMission(
	user: SessionUser,
	input: Partial<{ name: string; payload: Payload; visibility: string }> = {}
): Promise<Detail> {
	const body = {
		name: "Decoy scouts",
		payload: PAYLOAD,
		visibility: "unlisted",
		...input,
	};
	return ok<Detail>(await call("POST", "", user, { body, kind: KIND }), 201);
}

describe("missions", () => {
	test("a saved mission reads back with its .pop as written", async () => {
		const owner = await makeUser();
		const saved = await saveMission(owner);
		expect(saved.kind).toBe("mission");
		expect(saved.owner.id).toBe(owner.id);
		const reader = await makeUser();
		const read = await ok<Detail>(
			await call("GET", `/${saved.slug}`, reader, { kind: KIND })
		);
		expect(read.payload).toEqual(PAYLOAD);
		expect(read.name).toBe("Decoy scouts");
	});

	test("a private mission is its owner's alone", async () => {
		const owner = await makeUser();
		const saved = await saveMission(owner, { visibility: "private" });
		const other = await makeUser();
		await expectError(
			await call("GET", `/${saved.slug}`, other, { kind: KIND }),
			404,
			"NOT_FOUND"
		);
		await ok<Detail>(
			await call("GET", `/${saved.slug}`, owner, { kind: KIND })
		);
	});

	test("the public list shows the preview, not the file", async () => {
		const owner = await makeUser();
		const saved = await saveMission(owner, { visibility: "public" });
		await saveMission(owner, { visibility: "unlisted" });
		const page = await ok<Page>(await call("GET", "", null, { kind: KIND }));
		expect(page.items.map((row) => row.slug)).toEqual([saved.slug]);
		expect(page.items[0]?.payload).toEqual({
			map: "mvm_decoy",
			needsRafmod: false,
			schemaVersion: 1,
			waves: 1,
		});
	});

	test("a player copies a public mission and edits the copy", async () => {
		const owner = await makeUser();
		const saved = await saveMission(owner, { visibility: "public" });
		const other = await makeUser();
		const copy = await ok<Detail>(
			await call("POST", `/${saved.slug}/fork`, other, {
				body: { name: "My decoy" },
				kind: KIND,
			}),
			201
		);
		expect(copy.owner.id).toBe(other.id);
		expect(copy.forkedFrom).toEqual({ name: saved.name, slug: saved.slug });
		expect(copy.visibility).toBe("private");
		const edited = await ok<Detail>(
			await call("PATCH", `/${copy.slug}`, other, {
				body: { payload: { ...PAYLOAD, needsRafmod: true } },
				kind: KIND,
			})
		);
		expect(edited.payload.needsRafmod).toBe(true);
		await expectError(
			await call("PATCH", `/${saved.slug}`, other, {
				body: { name: "Not mine" },
				kind: KIND,
			}),
			403,
			"FORBIDDEN"
		);
	});

	test("refuses a map name with spaces and an oversized file", async () => {
		const owner = await makeUser();
		const badMap = { ...PAYLOAD, map: "mvm decoy" };
		await expectError(
			await call("POST", "", owner, {
				body: { name: "Bad map", payload: badMap },
				kind: KIND,
			}),
			400,
			"VALIDATION_ERROR"
		);
		const huge = { ...PAYLOAD, pop: "x".repeat(MISSION_POP_MAX_LENGTH + 1) };
		await expectError(
			await call("POST", "", owner, {
				body: { name: "Too big", payload: huge },
				kind: KIND,
			}),
			400,
			"VALIDATION_ERROR"
		);
	});
});
