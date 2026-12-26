// The First steps of a new player (#2089): the steps on the website for who has
// them, the last one waiting for the next day, nothing for anybody else, and
// the window where staff change them.
import { expect, test } from "@playwright/test";

import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, shoot } from "./kit";

const NAME = "First steps";

/** The pack as the job makes it, with three steps done by the player. */
const PLAY = `
	const { ensureModeModules } = await import(
		"./src/services/challenges/mode-modules"
	);
	const { ensureFirstStepsPack } = await import(
		"./src/services/challenges/first-steps-pack"
	);
	for (const code of ["kill", "play_wave"]) {
		await db.LawModuleModel.updateOne({ code }, { $setOnInsert: { code } }, { upsert: true });
	}
	for (const item of [
		{ legacyId: 2302, name: "XP", quality: "Legendary", type: "Display" },
		{ legacyId: 2303, name: "Gems", quality: "Mythic", type: "Display" },
		{ legacyId: 2517, name: "Epic Chest", quality: "Epic", type: "Miscellaneous" },
	]) {
		await db.StoreItemModel.updateOne({ legacyId: item.legacyId }, { $setOnInsert: item }, { upsert: true });
	}
	await ensureModeModules();
	const made = await ensureFirstStepsPack(new Date(Date.now() - 86_400_000));
	const set = await db.ChallengeSetModel.findOne({ seasonKey: "first-steps" }).lean();
	if (!set) {
		throw new Error(JSON.stringify(made));
	}
	const steps = await db.ChallengeModel.find({ setId: set._id }).sort({ position: 1 }).lean();
	const now = Date.now();
	for (const [n, step] of steps.entries()) {
		const done = n < 3;
		await db.UserChallengeModel.updateOne(
			{ challengeId: step._id, userId: user._id },
			{ $set: {
				completedAt: done ? new Date(now - (20 - n * 4) * 60_000) : null,
				progress: done ? step.points : 0,
				receivedAt: new Date(now - 25 * 60_000),
				setId: set._id,
				status: done ? "completed" : "active",
				steamId: user.steamId,
			} },
			{ upsert: true }
		);
	}
`;

test("a new player's First steps on the website", async ({ browser }) => {
	test.setTimeout(300_000);
	const { context, page } = await enter(browser, "user");
	inDatabase("start the First steps", PLAY, { KEY: "u06" });

	await test.step("three are done, the last one says when it opens", async () => {
		await page.goto("/contracts/campaign?show=all");
		await page
			.locator("nav [data-set]")
			.filter({ hasText: NAME, visible: true })
			.click(SLOW);
		const campaign = page.getByRole("region", { exact: true, name: NAME });
		await expect(campaign.getByText("Join the fight").first()).toBeVisible(
			SLOW
		);
		await expect(
			campaign.getByText("Play again tomorrow").first()
		).toBeVisible();
		await shoot(page, "2089-first-steps");
	});
	await context.close();

	await test.step("nobody else sees them", async () => {
		const other = await enter(browser, "user2");
		await other.page.goto("/contracts/campaign?show=all");
		await expect(
			other.page.locator("nav [data-set]").filter({ visible: true }).first()
		).toBeVisible(SLOW);
		await expect(
			other.page.locator("nav [data-set]").filter({ hasText: NAME })
		).toHaveCount(0);
		await other.context.close();
	});

	await test.step("staff change them", async () => {
		const staff = await enter(browser, "root");
		await staff.page.goto("/admin/campaigns");
		await staff.page
			.getByRole("button", { exact: true, name: `Edit ${NAME}` })
			.click(SLOW);
		const dialog = staff.page.getByRole("dialog");
		await expect(
			dialog.getByRole("switch", { name: "New players only" })
		).toBeChecked(SLOW);
		await shoot(staff.page, "2089-edit");
		await dialog
			.getByRole("button", { name: "4. Play again tomorrow" })
			.click();
		await expect(dialog.getByLabel("Opens after (hours)")).toHaveValue("10");
		await dialog
			.getByLabel("Opens after (hours)")
			.evaluate((field) => field.scrollIntoView({ block: "center" }));
		await shoot(staff.page, "2089-edit-step");
		await staff.context.close();
	});
});
