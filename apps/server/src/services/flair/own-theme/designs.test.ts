// A Titan+ member's own themes: up to five, a draft beside the saved design,
// the theme slot, and what happens when Titan+ ends or a piece is sold.
import { describe, expect, test } from "bun:test";
import { OWN_SITE_THEME_ITEM } from "@hype/contracts/site-themes";
import type { ThemeDesignPlace } from "@hype/contracts/theme-designs";
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import type { ThemeLookInput } from "@hype/contracts/theme-look-schemas";
import { FlairUnlockModel, ProfileModel, ThemeDesignModel } from "@hype/db";

import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../../commerce/test-helpers";
import { loadProfileCards } from "../../core/user-cards";
import { equipFlair, getMyFlair } from "../flair";
import { takeOffLostLook } from "../lost-look";
import {
	createDesign,
	type DesignOwner,
	deleteDesign,
	discardDraft,
	listDesigns,
	saveDesign,
	saveDraft,
	wearDesign,
} from "./designs";
import { eraseDesigns } from "./pictures";

setupTestDb("own-theme");

const DAY_MS = 86_400_000;
const NAME = "Winter";

const LOOK: ThemeLookInput = {
	day: { button: "#7a4300", card: "#ffffff", page: "#f4efe4", text: "#221a10" },
	motion: "snow",
	night: {
		button: "#ffc46b",
		card: "#1d2230",
		page: "#10131c",
		text: "#f2f4fa",
	},
	pieces: {},
	scene: { id: "2fort", kind: "ready" },
};

async function member(owned: string[] = []): Promise<DesignOwner> {
	const plusUntil = new Date(Date.now() + 30 * DAY_MS);
	const userId = await makeUser({}, { plusUntil });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await FlairUnlockModel.insertMany(
		owned.map((itemId) => ({ itemId, steamId }))
	);
	return { plusUntil, steamId, userId };
}

async function worn(
	owner: DesignOwner,
	look: ThemeLookInput = LOOK,
	places?: ThemeDesignPlace[]
) {
	const { id } = await createDesign(owner, { look, name: NAME });
	await saveDesign(owner, id, { look, name: NAME });
	await wearDesign(owner, id, places);
	return id;
}

const equipped = async ({ steamId }: DesignOwner) =>
	(await getMyFlair(steamId)).equipped;

const shown = async ({ steamId }: DesignOwner) =>
	(await loadProfileCards([steamId], { by: "steamId" })).get(steamId)?.flair;

async function endPlus(owner: DesignOwner): Promise<DesignOwner> {
	const plusUntil = new Date(Date.now() - DAY_MS);
	await ProfileModel.updateOne({ userId: owner.userId }, { plusUntil });
	return { ...owner, plusUntil };
}

describe("designs", () => {
	test("keeps a draft beside the saved design", async () => {
		const owner = await member();
		const first = await createDesign(owner, { look: LOOK, name: NAME });
		expect(first).toMatchObject({ look: null, name: NAME, savedAt: null });
		await expect(wearDesign(owner, first.id)).rejects.toMatchObject({
			code: "THEME_DESIGN_UNSAVED",
		});
		await expect(discardDraft(owner, first.id)).rejects.toMatchObject({
			code: "THEME_DESIGN_UNSAVED",
		});
		const { design } = await saveDesign(owner, first.id, {
			look: LOOK,
			name: NAME,
		});
		expect(design).toMatchObject({ draft: null, look: LOOK });
		await saveDraft(owner, first.id, {
			look: { ...LOOK, motion: "fog" },
			name: NAME,
		});
		const { designs, worn: on } = await listDesigns(owner);
		expect(on).toBeNull();
		expect(designs).toHaveLength(1);
		expect(designs[0]?.draft?.motion).toBe("fog");
		expect(designs[0]?.look?.motion).toBe("snow");
		expect((await discardDraft(owner, first.id)).draft).toBeNull();
	});

	test("five at most, also when they are made at once", async () => {
		const owner = await member();
		const { failed, ok } = await race(7, () =>
			createDesign(owner, { look: LOOK, name: NAME })
		);
		expect(ok).toHaveLength(5);
		for (const error of failed) {
			expect(error).toMatchObject({ code: "THEME_DESIGN_LIMIT", status: 409 });
		}
		await deleteDesign(owner, ok[2]?.id ?? "");
		await createDesign(owner, { look: LOOK, name: NAME });
		expect((await listDesigns(owner)).designs).toHaveLength(5);
	});

	test("belong to one player", async () => {
		const [owner, other] = [await member(), await member()];
		const id = await worn(owner);
		const body = { look: LOOK, name: "Mine" };
		for (const attempt of [
			() => saveDraft(other, id, body),
			() => saveDesign(other, id, body),
			() => wearDesign(other, id),
			() => deleteDesign(other, id),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(attempt()).rejects.toMatchObject({
				code: "THEME_DESIGN_NOT_FOUND",
			});
		}
		expect((await listDesigns(owner)).designs[0]?.name).toBe(NAME);
	});

	test("saving corrects colours and leaves out what is not owned", async () => {
		const owner = await member(["frame-ring"]);
		const { id } = await createDesign(owner, { look: LOOK, name: NAME });
		const { design, dropped, fixes } = await saveDesign(owner, id, {
			look: {
				...LOOK,
				night: { ...LOOK.night, text: "#20242f" },
				pieces: { frame: "frame-ring", nameplate: "plate-theme-titan" },
				scene: { kind: "theme", theme: "theme-titan" },
			},
			name: NAME,
		});
		expect(dropped).toEqual(["scene", "nameplate"]);
		expect(fixes).toEqual({ day: [], night: ["text"] });
		expect(design.look?.pieces).toEqual({ frame: "frame-ring" });
		expect(design.look?.scene.kind).toBe("blend");
	});

	test("deleting the account removes them", async () => {
		const owner = await member();
		await worn(owner);
		expect(await eraseDesigns(owner.userId)).toBe(1);
		expect(
			await ThemeDesignModel.countDocuments({ userId: owner.userId })
		).toBe(0);
	});
});

describe("worn", () => {
	test("goes over the player's own look, and a save changes it at once", async () => {
		const owner = await member(["frame-ring", "hat-party"]);
		await equipFlair(owner.steamId, "frame", "frame-ring");
		await equipFlair(owner.steamId, "hat", "hat-party");
		const id = await worn(owner);
		expect(await shown(owner)).toEqual<unknown>({
			frame: "frame-ring",
			hat: "hat-party",
			own: { id, look: LOOK },
			theme: OWN_THEME_ID,
		});
		expect((await listDesigns(owner)).worn).toBe(id);
		await saveDesign(owner, id, {
			look: { ...LOOK, motion: "stars" },
			name: NAME,
		});
		expect((await shown(owner))?.own?.look.motion).toBe("stars");
		await equipFlair(owner.steamId, "theme", null);
		expect((await profileOf(owner.userId))?.flair).toEqual({
			frame: "frame-ring",
			hat: "hat-party",
		});
	});

	test("deleting the worn design takes it off", async () => {
		const owner = await member();
		await deleteDesign(owner, await worn(owner));
		expect(await shown(owner)).toBeNull();
	});

	test("stops showing when Titan+ ends, and is back on renewal", async () => {
		const owner = await member(["frame-ring"]);
		const id = await worn(owner);
		const ended = await endPlus(owner);
		expect(await shown(owner)).toBeNull();
		expect((await getMyFlair(owner.steamId)).equipped).toEqual({});
		expect(await listDesigns(ended)).toMatchObject({ plus: false, worn: id });
		const body = { look: LOOK, name: NAME };
		for (const attempt of [
			() => createDesign(ended, body),
			() => saveDraft(ended, id, body),
			() => saveDesign(ended, id, body),
			() => wearDesign(ended, id),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(attempt()).rejects.toMatchObject({
				code: "PLUS_REQUIRED",
				status: 403,
			});
		}
		// Meanwhile a piece goes on and comes off as if there were no theme.
		await equipFlair(owner.steamId, "frame", "frame-ring");
		expect(await shown(owner)).toEqual({ frame: "frame-ring" });
		await equipFlair(owner.steamId, "frame", null);
		expect(await shown(owner)).toBeNull();
		await ProfileModel.updateOne(
			{ userId: owner.userId },
			{ plusUntil: owner.plusUntil }
		);
		expect((await shown(owner))?.own).toEqual<unknown>({ id, look: LOOK });
	});

	test("a piece that is sold leaves the worn design, the rest stays", async () => {
		// A theme is its page alone: its nameplate is an item of its own (#1850).
		const owner = await member([
			"frame-laurel",
			"plate-theme-titan",
			"theme-titan",
		]);
		await worn(owner, {
			...LOOK,
			pieces: { frame: "frame-laurel", nameplate: "plate-theme-titan" },
			scene: { kind: "theme", theme: "theme-titan" },
		});
		expect((await shown(owner))?.own?.look.scene.kind).toBe("theme");
		const lose = async (itemId: string) => {
			await FlairUnlockModel.deleteOne({ itemId, steamId: owner.steamId });
			expect(await takeOffLostLook(owner.userId)).toBe(1);
			return (await shown(owner))?.own?.look;
		};
		const look = await lose("theme-titan");
		expect(look?.pieces.nameplate).toBe("plate-theme-titan");
		expect(look?.scene.kind).toBe("blend");
		expect((await lose("plate-theme-titan"))?.pieces).toEqual({
			frame: "frame-laurel",
		});
	});
});

describe("worn on the whole website (#1947)", () => {
	const SITE: ThemeDesignPlace[] = ["site"];
	const OTHER = { ...LOOK, motion: "stars" } as const;

	test("each place has its own design, and only the member sees this one", async () => {
		const owner = await member();
		const id = await worn(owner);
		const site = await worn(owner, OTHER, SITE);
		expect(await equipped(owner)).toEqual<unknown>({
			own: { id, look: LOOK },
			siteOwn: { id: site, look: OTHER },
			siteTheme: OWN_SITE_THEME_ITEM,
			theme: OWN_THEME_ID,
		});
		expect(await listDesigns(owner)).toMatchObject({
			worn: id,
			wornSite: site,
		});
		expect(await shown(owner)).toEqual<unknown>({
			own: { id, look: LOOK },
			theme: OWN_THEME_ID,
		});
		await equipFlair(owner.steamId, "theme", null);
		expect(await shown(owner)).toBeNull();
		expect((await equipped(owner)).siteOwn?.id).toBe(site);
	});

	test("a save changes it at once, a delete takes it off", async () => {
		const owner = await member();
		const id = await worn(owner, LOOK, ["profile", "site"]);
		await saveDesign(owner, id, { look: OTHER, name: NAME });
		const { own, siteOwn } = await equipped(owner);
		expect([own?.look.motion, siteOwn?.look.motion]).toEqual([
			"stars",
			"stars",
		]);
		await deleteDesign(owner, id);
		expect(await equipped(owner)).toEqual({});
		expect((await listDesigns(owner)).wornSite).toBeNull();
	});

	test("a theme of the shop takes its place", async () => {
		const owner = await member(["site-mann-co"]);
		await worn(owner, LOOK, SITE);
		await equipFlair(owner.steamId, "siteTheme", "site-mann-co");
		expect((await profileOf(owner.userId))?.flair).toEqual({
			siteTheme: "site-mann-co",
		});
		await worn(owner, LOOK, SITE);
		await equipFlair(owner.steamId, "siteTheme", null);
		expect((await profileOf(owner.userId))?.flair ?? {}).toEqual({});
	});

	test("is off while Titan+ is, and back on renewal", async () => {
		const owner = await member();
		const id = await worn(owner, LOOK, SITE);
		const ended = await endPlus(owner);
		expect(await equipped(owner)).toEqual({});
		expect(await listDesigns(ended)).toMatchObject({
			plus: false,
			wornSite: id,
		});
		await ProfileModel.updateOne(
			{ userId: owner.userId },
			{ plusUntil: owner.plusUntil }
		);
		expect((await equipped(owner)).siteOwn?.id).toBe(id);
	});

	test("a scene that is sold leaves it", async () => {
		const owner = await member(["theme-titan"]);
		const scene = { kind: "theme", theme: "theme-titan" } as const;
		await worn(owner, { ...LOOK, scene }, SITE);
		await FlairUnlockModel.deleteOne({
			itemId: "theme-titan",
			steamId: owner.steamId,
		});
		expect(await takeOffLostLook(owner.userId)).toBe(1);
		expect((await equipped(owner)).siteOwn?.look.scene.kind).toBe("blend");
	});
});
