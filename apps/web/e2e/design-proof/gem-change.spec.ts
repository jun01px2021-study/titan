// "Change colour" of coloured gems is the Bank's Exchange box (#2026): a demo
// player changes red into blue on it, and every exchange still opens on it.
import { expect, type Page, test } from "@playwright/test";

import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter } from "./kit";

const TABLET = { height: 1180, width: 820 };
const GIVE_GEMS = `
	await db.ProfileModel.updateOne(
		{ userId: user._id },
		{ $set: { bluegems: 5, greengems: 2, redgems: 40, yellowgems: 0 } }
	);
`;
const EXCHANGES = [
	["gems", "credits"],
	["refined", "gems"],
	["refined", "credits"],
	["keys", "plus"],
	["keys", "gems"],
	["card", "keys"],
	["card", "refined"],
] as const;

const boxOf = (page: Page) => page.locator("[data-swap-card]");
const shoot = (page: Page, name: string) =>
	shootPage(page, name, [PHONE, TABLET, DESKTOP], {
		at: boxOf(page),
		suite: "design-proof",
	});

test("red gems change into blue ones on the Exchange's box", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const { context, page } = await enter(browser, "user2");
	inDatabase("give coloured gems", GIVE_GEMS, { KEY: "u07" });
	await page.goto("/bank/coloured-gems");
	const box = boxOf(page);
	const pay = box.getByLabel("You pay: Red gems", { exact: true });
	const change = box.getByRole("button", {
		exact: true,
		name: "Change colour",
	});
	const receives = (words: string) =>
		expect(
			box.getByLabel(`You receive: ${words}`, { exact: true })
		).toBeVisible(SLOW);

	await test.step("only whole changes, and it says why", async () => {
		await expect(pay).toBeVisible(SLOW);
		await pay.fill("4");
		await expect(
			box.getByText("3 red gems make 1 blue gem, so pay 3 or 6.")
		).toBeVisible();
		await expect(change).toBeDisabled();
		await shoot(page, "2026-reason");
	});

	await test.step("Max and the quick amounts", async () => {
		await box.getByRole("button", { exact: true, name: "Max" }).click();
		await expect(pay).toHaveValue("39");
		await receives("13 blue gems");
		await box.getByRole("button", { exact: true, name: "15" }).click();
		await expect(pay).toHaveValue("15");
		await receives("5 blue gems");
		await shoot(page, "2026-box");
	});

	await test.step("the picker has the four colours", async () => {
		await box.getByRole("button", { name: /^You receive: Blue gems/ }).click();
		await expect(
			page.getByRole("button", { name: /^Green gems.*You have 2/ })
		).toBeVisible();
		await page.waitForTimeout(400);
		await shoot(page, "2026-picker");
		await page.reload();
	});

	await test.step("it asks first, then the gems change", async () => {
		await pay.fill("15");
		await change.click();
		const question = page.getByRole("alertdialog");
		await expect(question).toContainText("This cannot be undone.");
		await shoot(page, "2026-question");
		await question.getByRole("button", { exact: true, name: "Change" }).click();
		await expect(pay).toHaveValue("", SLOW);
		await box.getByRole("button", { exact: true, name: "Max" }).click();
		await expect(pay).toHaveValue("24", SLOW);
	});

	await test.step("the arrow turns the two around", async () => {
		await box.getByRole("button", { name: /^Turn around/ }).click();
		await expect(box).toHaveAttribute("data-swap-card", "bluegems-redgems");
		await box.getByRole("button", { exact: true, name: "Max" }).click();
		// The 5 from before and the 5 that were changed.
		await receives("3 red gems");
	});
	await context.close();
});

test("every exchange still opens on the box", async ({ browser }) => {
	test.setTimeout(300_000);
	const { context, page } = await enter(browser, "user2");
	for (const [pay, get] of EXCHANGES) {
		await test.step(`${pay} for ${get}`, async () => {
			await page.goto(`/bank/exchange?pay=${pay}&get=${get}`);
			const box = boxOf(page);
			await expect(box).toHaveAttribute(
				"data-swap-card",
				`${pay}-${get}`,
				SLOW
			);
			await expect(
				box.getByRole("button", { name: /^You pay:/ })
			).toBeVisible();
			await expect(
				box.getByRole("button", { name: /^You receive:/ })
			).toBeVisible();
			await expect(
				// Titan+ is typed in months, on the side that is received.
				box.getByRole("textbox", { name: /^You (pay|receive):/ }).first()
			).toBeVisible();
			await shoot(page, `2026-exchange-${pay}-${get}`);
		});
	}
	await page.goto("/bank/exchange?pay=gems&get=credits");
	const box = boxOf(page);
	await box.getByLabel("You pay: Gems", { exact: true }).fill("100", SLOW);
	await expect(
		box.getByLabel(/^You receive: \$[1-9].* credits$/)
	).toBeVisible();
	// The Exchange never offers coloured gems.
	await box.getByRole("button", { name: /^You pay: Gems/ }).click();
	await expect(
		page.getByRole("button", { name: /^Refined Metal/ })
	).toBeVisible(SLOW);
	await expect(page.getByRole("button", { name: /^Red gems/ })).toHaveCount(0);
	await context.close();
});
