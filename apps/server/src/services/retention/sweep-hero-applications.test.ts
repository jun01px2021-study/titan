// Accepted Hero applications past their 12 months, against the local replica
// set: the application goes as the privacy page says, and the player keeps
// the Hero level and title it gave (./application-rule keepHeroLevels).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { mongoose, RoleLevelModel, StaffApplicationModel } from "@hype/db";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { shownRoleLevelsOf, titleRoleHolders } from "../titles/role-levels";
import { decidedApplicationRule, KEPT_HERO_REASON } from "./application-rule";
import { runRetention } from "./sweep";
import {
	closeRetentionDb,
	daysAgo,
	emptyCollections,
	insertApplication,
	insertTicket,
	insertUser,
	newSteamId,
	openRetentionDb,
	type Player,
	SETUP_TIMEOUT_MS,
	stillThere,
} from "./test-helpers";

const sweep = (mode: "count" | "delete" = "delete") =>
	runRetention({
		limits: { pauseMs: 0 },
		mode,
		rules: [decidedApplicationRule],
	});

/** An application decided, and its ticket closed, over 12 months ago. */
async function oldApplication(
	applicant: Player,
	fields: Record<string, unknown> = { position: "hero", status: "accepted" }
) {
	const ticketId = await insertTicket(applicant, {
		ref: { id: "hero", type: "application" },
	});
	return await insertApplication(applicant, ticketId, 1200, {
		...(fields.status ? { decidedAt: daysAgo(400) } : {}),
		...fields,
	});
}

const levelsOf = (player: Player) => shownRoleLevelsOf(String(player.id));

/** The title keys of the player's roles. */
const titlesOf = async (player: Player) =>
	(await titleRoleHolders([player.id])).map(([, role]) => role);

const levelRows = () => RoleLevelModel.collection.find({}).toArray();

beforeAll(() => openRetentionDb(SERVER_TEST_DB_URL), SETUP_TIMEOUT_MS);
afterAll(closeRetentionDb);
beforeEach(emptyCollections);

describe("an accepted Hero", () => {
	test("keeps the level and the title when the application is deleted", async () => {
		const hero = await insertUser();
		const application = await oldApplication(hero);
		expect(await levelsOf(hero)).toEqual([{ level: 1, role: "hero" }]);
		await sweep();
		expect(await stillThere(StaffApplicationModel, application)).toBe(false);
		expect(await levelsOf(hero)).toEqual([{ level: 1, role: "hero" }]);
		expect(await titlesOf(hero)).toEqual(["hero"]);
		const rows = await levelRows();
		expect(rows).toMatchObject([
			{ level: 1, reason: KEPT_HERO_REASON, role: "hero" },
		]);
		expect(String(rows[0]?.userId)).toBe(String(hero.id));
	});

	test("with two accepted applications gets one level row", async () => {
		const hero = await insertUser();
		await oldApplication(hero);
		await oldApplication(hero);
		await sweep();
		expect(await StaffApplicationModel.collection.countDocuments()).toBe(0);
		expect(await levelRows()).toHaveLength(1);
	});

	test("a higher level staff set stays exactly as it is", async () => {
		const hero = await insertUser();
		await oldApplication(hero);
		await RoleLevelModel.collection.insertOne({
			level: 3,
			reason: "runs events",
			role: "hero",
			setAt: new Date("2026-01-01"),
			setBy: new mongoose.Types.ObjectId(),
			userId: hero.id,
		});
		const before = await levelRows();
		await sweep();
		expect(await levelRows()).toEqual(before);
		expect(await levelsOf(hero)).toEqual([{ level: 3, role: "hero" }]);
	});
});

describe("nobody else gets a level", () => {
	test("rejected or undecided Heroes, and other accepted positions", async () => {
		const rejected = await insertUser();
		await oldApplication(rejected, { position: "hero", status: "rejected" });
		await oldApplication(await insertUser(), { position: "hero" });
		await oldApplication(await insertUser(), {
			position: "moderator",
			status: "accepted",
		});
		await sweep();
		expect(await StaffApplicationModel.collection.countDocuments()).toBe(0);
		expect(await levelRows()).toEqual([]);
		expect(await titlesOf(rejected)).toEqual([]);
	});

	test("a deleted account: its application goes and leaves no row behind", async () => {
		const gone = {
			id: new mongoose.Types.ObjectId(),
			name: "gone",
			steamId: newSteamId(),
		};
		await oldApplication(gone);
		await sweep();
		expect(await StaffApplicationModel.collection.countDocuments()).toBe(0);
		expect(await levelRows()).toEqual([]);
	});

	test("a counting run writes no level", async () => {
		const application = await oldApplication(await insertUser());
		await sweep("count");
		expect(await stillThere(StaffApplicationModel, application)).toBe(true);
		expect(await levelRows()).toEqual([]);
	});
});
