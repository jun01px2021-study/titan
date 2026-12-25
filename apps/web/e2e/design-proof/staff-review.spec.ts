// Staff see everything and decide in the list itself (#2002): Workshop items
// with their picture, model, sound or text, balance changes with old and new,
// and community votes with their options and answers. As a moderator, an admin
// and root, on a phone, a tablet and a desktop, light and dark.
import { randomUUID } from "node:crypto";

import { encodeWavPcm16, sineWave } from "@hype/contracts/wav";
import {
	type Browser,
	expect,
	type Locator,
	type Page,
	test,
} from "@playwright/test";

import { BASE_URL } from "../env";

import { type Api, runId, type Session } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW, write } from "../social-proof/kit";
import { enter } from "./kit";

// In order: the second walk decides what the first one looks at.
test.describe.configure({ mode: "default" });

const SIZES = [PHONE, { height: 1180, width: 820 }, DESKTOP];
const ITEMS = "/admin/workshop-reviews";
const VOTES = "/admin/workshop-reviews/votes";
const BALANCE = "/api/servers/admin/balance/x1000-pvp";
const REASON = "Tried it on a test server, it looks good.";
const VOTE = "Favourite Halloween item?";

/** One waiting demo item of each look: a title, and its name in a picture. */
const KINDS = [
	["Golden Wrench Trail", "item"],
	["The Tankbreaker (rocket launcher)", "weapon"],
	["mvm_ironworks", "map"],
	["Battle call: charge fanfare", "sound"],
	["Name Tag: The Unkillable", "name-tag"],
	["Join message: grand entrance", "chat-text"],
	["Nameplate: Sunset Stripes", "nameplate"],
] as const;

const shoot = (page: Page, name: string, at: Locator) =>
	shootPage(page, `2002-${name}`, SIZES, { at, suite: "design-proof" });

/** The card of one item or vote in a staff list. */
const cardOf = (page: Page, title: string) =>
	page
		.getByRole("main")
		.first()
		.getByRole("listitem")
		.filter({ has: page.getByRole("heading", { exact: true, name: title }) });

const press = (where: Locator, name: string) =>
	where.getByRole("button", { exact: true, name });

/** Items of the Item Designer: a text style, a chat text, a look for the site. */
const LOOKS = [
	[
		"Name Tag: The Unkillable",
		{
			color: "ffd700",
			kind: "name-tag",
			tagAfterName: false,
			tagText: "The #4bdeffUnkillable",
		},
	],
	[
		"Join message: grand entrance",
		{
			color: "64e765",
			kind: "join-message",
			tagText: "{name} burst through the door",
		},
	],
	[
		"Nameplate: Sunset Stripes",
		{
			kind: "nameplate",
			look: "plate-made:1.ffb347_ff5e62.100.stripes.none.none.none",
		},
	],
] as const;

/** A short beep of a battle call, uploaded the way the Item Designer does. */
async function uploadCall({ context }: Session): Promise<string> {
	const rate = 44_100;
	const wav = encodeWavPcm16(sineWave(1, rate, 440, 0.6), rate);
	const res = await context.request.post("/api/workshop/uploads/audio", {
		headers: { "idempotency-key": randomUUID(), origin: BASE_URL },
		multipart: {
			file: {
				buffer: Buffer.from(wav),
				mimeType: "audio/wav",
				name: "call.wav",
			},
			kind: "battle-call",
		},
	});
	expect(res.ok(), await res.text()).toBe(true);
	return ((await res.json()) as { id: string }).id;
}

/** The demo data has the items with files; a player sends the designed ones. */
async function sendDesigned(browser: Browser): Promise<void> {
	const player = await enter(browser, "user");
	const uploadId = await uploadCall(player);
	const call = { kind: "battle-call", uploadId };
	for (const [title, designer] of [
		...LOOKS,
		["Battle call: charge fanfare", call] as const,
	]) {
		await write(player.api, "POST", "/api/workshop/submissions", {
			creator: true,
			description: "Made in the Item Designer.",
			designer,
			itemName: title.split(": ")[1],
			itemRarity: "Rare",
			tags: ["Item Designer"],
			title,
			type: "Item",
		});
	}
	await player.context.close();
}

/** An admin's change of a weapon: it waits for two other staff members. */
async function proposeBalance(api: Api): Promise<string> {
	const { body } = await api.get<{ version: number }>("/api/balance/x1000-pvp");
	const { reviewId } = await write<{ reviewId: string }>(api, "POST", BALANCE, {
		base: body.version,
		changes: [
			{
				attributes: [
					{ name: "fire rate bonus", value: "0.4" },
					{ name: "damage bonus", value: "6" },
				],
				id: "tf_weapon_bat",
			},
		],
		note: `Bat ${runId()}`,
	});
	return reviewId;
}

test("staff see every item and vote in full in the list", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	await sendDesigned(browser);
	const admin = await enter(browser, "admin");
	const reviewId = await proposeBalance(admin.api);
	await admin.context.close();

	for (const role of ["mod", "admin", "root"] as const) {
		await test.step(role, async () => {
			const { context, page } = await enter(browser, role);
			await page.goto(ITEMS);
			for (const [title, name] of KINDS) {
				const card = cardOf(page, title);
				await card.scrollIntoViewIfNeeded(SLOW);
				await expect(press(card, "Accept")).toBeVisible(SLOW);
				await expect(press(card, "Decline")).toBeVisible();
				// Everyone gets the first; a moderator's walk has all of them.
				if (role === "mod" || name === "item") {
					await shoot(page, `${role}-${name}`, card);
				}
			}
			const balance = page
				.getByRole("main")
				.first()
				.getByRole("listitem")
				.filter({ has: page.locator(`a[href$="${reviewId}"]`) });
			await balance.scrollIntoViewIfNeeded(SLOW);
			await expect(
				balance.getByText("damage", { exact: false }).first()
			).toBeVisible(SLOW);
			if (role === "mod") {
				await shoot(page, "mod-balance", balance);
			}

			await page.goto(VOTES);
			const vote = cardOf(page, VOTE);
			await expect(vote).toBeVisible(SLOW);
			for (const option of ["Haunted Gift", "Halloween Chest", "Skull Charm"]) {
				await expect(vote.getByText(option).first()).toBeVisible();
			}
			await expect(press(vote, "Accept")).toBeVisible();
			await shoot(page, `${role}-community-vote`, vote);
			await context.close();
		});
	}
});

test("a moderator votes on the card, and a saved filter hides nothing", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const { context, page } = await enter(browser, "mod");
	const title = "The Tankbreaker (rocket launcher)";

	await test.step("the reason opens on the card", async () => {
		await page.goto(ITEMS);
		const card = cardOf(page, title);
		await card.scrollIntoViewIfNeeded(SLOW);
		await press(card, "Accept").click();
		await card.getByLabel("Reason").fill(REASON);
		await shoot(page, "vote-reason", card.getByLabel("Reason"));
		await press(card, "Send vote").click();
		await expect(card.getByText("You voted accept")).toBeVisible(SLOW);
		await expect(page).toHaveURL(ITEMS);
		await shoot(page, "vote-sent", card.getByText("You voted accept"));
	});

	await test.step("a filter that fits nothing is not kept", async () => {
		await page.goto(VOTES);
		const vote = cardOf(page, VOTE);
		await expect(vote).toBeVisible(SLOW);
		await page.getByRole("radio", { exact: true, name: "Bugs" }).click();
		const all = press(page.getByRole("main").first(), "Show all votes");
		await expect(all).toBeVisible(SLOW);
		await shoot(page, "filter-empty", all);
		// Coming back later, from the menu: the vote is there.
		await page.goto(ITEMS);
		await page.goto(VOTES);
		await expect(vote).toBeVisible(SLOW);
	});

	await test.step("accepting a community vote takes it off the list", async () => {
		const vote = cardOf(page, VOTE);
		await press(vote, "Accept").click();
		await expect(vote).toHaveCount(0, SLOW);
	});
	await context.close();
});
