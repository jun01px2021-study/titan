// Pages that open over the list they were opened from (#2015): one dialog, at
// the page's own address. Back and Forward close and open it, a refresh and a
// new tab get the full page, links inside it change what it shows, and what
// was done in it shows in the list. With E2E_PROOF_SHOTS=1 (e2e-one.yml) it
// also attaches shots, as close proof.
import { expect, type Page, type TestInfo, test } from "@playwright/test";

import { quietNetwork } from "../quiet-network";
import { clearRewards, openSession, runId, type Session } from "./helpers";

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";
const SIZES = [
	{ height: 844, width: 390 },
	{ height: 900, width: 1440 },
];
/** Long enough for a page to answer a press; some requests here never end. */
const SETTLE_MS = 2000;

const LIST = "/workshop/balance";
const SORTED = `${LIST}?sort=votes`;
const API = "/api/balance/x1000-pvp";
const WEAPON = "tf_weapon_shovel";
const WEAPON_PAGE =
	/\/workshop\/balance\/weapon\/x1000-pvp\/tf_weapon_shovel$/u;
const LIST_PAGE = /\/workshop\/balance\?sort=votes$/u;
const NEW_PAGE = /\/workshop\/balance\/new/u;
const WHY = "Why should it change?";

const dialogOf = (page: Page) => page.locator("[data-route-dialog]");
const historyOf = (page: Page) => page.evaluate(() => window.history.length);
const scrollOf = (page: Page) => page.evaluate(() => window.scrollY);

async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	const size = page.viewportSize();
	for (const next of SIZES) {
		await page.setViewportSize(next);
		await quietNetwork(page, SETTLE_MS);
		await info.attach(`${what}-${next.width}.png`, {
			body: await page.screenshot(),
			contentType: "image/png",
		});
	}
	if (size) {
		await page.setViewportSize(size);
	}
}

/** A change of a weapon that is open to votes. */
async function suggest({ api }: Session, damage: string): Promise<string> {
	const { version } = (await api.get<{ version: number }>(API)).body;
	const made = await api.send<{ id: string }>("POST", `${API}/suggestions`, {
		attributes: [
			{ name: "fire rate bonus", value: "0.4" },
			{ name: "damage bonus", value: damage },
		],
		base: version,
		id: WEAPON,
		reason: `Too weak ${runId()}`,
	});
	expect(made.status).toBe(200);
	return made.body.id;
}

test.describe
	.serial("a page over its list (#2015)", () => {
		let id = "";

		test("open, Back, Forward, refresh, new tab, links inside, a vote", async ({
			browser,
		}, info) => {
			test.setTimeout(180_000);
			const author = await openSession(browser, "user");
			const voter = await openSession(browser, "user2");
			await Promise.all([author, voter].map(({ api }) => clearRewards(api)));
			// Another try must not suggest the same change again.
			id = await suggest(author, String(5 + info.retry));
			const { page } = voter;
			const dialog = dialogOf(page);
			const row = page.locator(`main a[href$="${LIST}/${id}"]`).first();
			const votePage = new RegExp(`${LIST}/${id}$`, "u");

			await page.goto(SORTED);
			await quietNetwork(page, SETTLE_MS);
			await row.scrollIntoViewIfNeeded();
			const top = await scrollOf(page);
			const steps = await historyOf(page);

			// Open: its own address, over the list as it was.
			await row.click();
			await expect(page).toHaveURL(votePage);
			await expect(dialog.getByRole("heading", { level: 1 })).toBeVisible();
			await expect(row).toBeAttached();
			expect(await scrollOf(page)).toBe(top);
			await look(page, info, "vote-over-list");

			// Back closes it, Forward opens it again.
			await page.goBack();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(LIST_PAGE);
			expect(await scrollOf(page)).toBe(top);
			await page.goForward();
			await expect(dialog.getByRole("heading", { level: 1 })).toBeVisible();
			await expect(page).toHaveURL(votePage);

			// A vote in it shows in the list behind it.
			await dialog.getByRole("button", { exact: true, name: "For" }).click();
			await expect(dialog.getByText("You voted for it.")).toBeVisible();

			// A link inside changes what it shows: no second dialog or step.
			await dialog
				.getByRole("link", { name: "More about this weapon" })
				.click();
			await expect(page).toHaveURL(WEAPON_PAGE);
			await expect(
				dialog.getByRole("heading", { name: "Open votes" })
			).toBeVisible();
			await expect(dialog).toHaveCount(1);
			expect(await historyOf(page)).toBe(steps + 1);
			await look(page, info, "weapon-over-list");

			// The X goes back to the list, scrolled and sorted as it was.
			await dialog.getByRole("button", { name: "Close" }).click();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(LIST_PAGE);
			expect(await scrollOf(page)).toBe(top);
			await expect(
				page
					.locator("main li", { has: page.locator(`a[href$="${id}"]`) })
					.getByRole("button", { exact: true, name: "For" })
					.first()
			).toHaveAttribute("aria-pressed", "true");

			// A refresh, and a new tab, get the full page.
			await row.click();
			await expect(dialog).toBeVisible();
			await expect(page).toHaveURL(votePage);
			await page.reload();
			await expect(page.locator("main h1")).toBeVisible();
			await expect(dialog).toHaveCount(0);
			await look(page, info, "vote-full-page");
			await page.goto(SORTED);
			await quietNetwork(page, SETTLE_MS);
			const opened = voter.context.waitForEvent("page");
			await row.click({ modifiers: ["ControlOrMeta"] });
			const tab = await opened;
			await expect(tab.locator("main h1")).toBeVisible();
			await expect(dialogOf(tab)).toHaveCount(0);
			await expect(dialog).toHaveCount(0);
			await Promise.all([author, voter].map(({ context }) => context.close()));
		});

		test("a draft asks before it goes, and a new vote is in the list", async ({
			browser,
		}, info) => {
			test.setTimeout(180_000);
			const author = await openSession(browser, "user");
			await clearRewards(author.api);
			const { page } = author;
			const dialog = dialogOf(page);
			const question = page.getByRole("alertdialog");
			const why = dialog.getByLabel(WHY);

			await page.goto(`${LIST}/weapon/x1000-pvp/${WEAPON}`);
			await quietNetwork(page, SETTLE_MS);
			await page
				.locator("main")
				.getByRole("link", { name: "Suggest a change" })
				.click();
			await expect(page).toHaveURL(NEW_PAGE);
			await why.fill("Half a thought");
			await look(page, info, "form-over-weapon");

			await page.keyboard.press("Escape");
			await expect(question).toBeVisible();
			await question.getByRole("button", { name: "Cancel" }).click();
			await expect(question).toBeHidden();
			await expect(why).toHaveValue("Half a thought");

			// Back asks too, and stays on the form.
			await page.evaluate(() => window.history.back());
			await expect(question).toBeVisible();
			await expect(page).toHaveURL(NEW_PAGE);
			await expect(why).toHaveValue("Half a thought");
			await question.getByRole("button", { name: "Discard" }).click();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(WEAPON_PAGE);

			// The edit of a vote, saved in the dialog, shows behind it.
			await page.goto(`${LIST}/${id}`);
			await quietNetwork(page, SETTLE_MS);
			await page
				.locator("main")
				.getByRole("link", { exact: true, name: "Edit" })
				.click();
			const reason = `Much too weak ${runId()}`;
			await why.fill(reason);
			await dialog.getByRole("button", { name: "Save the edit" }).click();
			await expect(dialog).toBeHidden();
			await expect(page.locator("main").getByText(reason)).toBeVisible();

			// The same form as a full page goes on to the full page of the vote.
			await page.goto(`${LIST}/${id}/edit`);
			await quietNetwork(page, SETTLE_MS);
			const again = `Still too weak ${runId()}`;
			await page.locator("main").getByLabel(WHY).fill(again);
			await page.getByRole("button", { name: "Save the edit" }).click();
			await expect(page.locator("main").getByText(again)).toBeVisible();
			await expect(dialog).toHaveCount(0);

			const back = await author.api.send(
				"DELETE",
				`/api/balance/suggestions/${id}`
			);
			expect(back.status).toBeLessThan(300);
			await author.context.close();
		});
	});
