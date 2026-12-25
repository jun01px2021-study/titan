// Staff see everything and decide in the list itself (#2002): Workshop items
// with their picture, model, sound or text, balance changes with old and new,
// and community votes with their options and answers. As a moderator, an admin
// and root, on a phone, a tablet and a desktop, light and dark.
import { expect, type Locator, type Page, test } from "@playwright/test";

import { type Api, runId } from "../flows/helpers";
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
	["Join message: door kicker", "chat-text"],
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
	test.setTimeout(600_000);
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

	await test.step("the reason opens on the card", async () => {
		await page.goto(ITEMS);
		const card = cardOf(page, "Golden Wrench Trail");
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
