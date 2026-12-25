// Suggestions in the Balance Workshop (#1825) and the staff vote that puts a
// weapon change on the servers (#1824, #1706), with seeded accounts: a player
// suggests a change with old and new in view and another one votes (#1870); a
// player edits and takes back their own suggestion; an admin's change needs two
// other staff members, and never goes live twice. With E2E_PROOF_SHOTS=1
// (e2e-one.yml) it also attaches shots, as close proof.
import { expect, type Page, type TestInfo, test } from "@playwright/test";

import { quietNetwork } from "../quiet-network";
import {
	clearRewards,
	clickUntil,
	openSession,
	runId,
	type Session,
} from "./helpers";

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";

const SIZES = [
	{ height: 844, width: 390 },
	{ height: 900, width: 1440 },
];
const THEMES = ["dark", "light"] as const;
/** Colours that fade are at their end. */
const THEME_MS = 300;
/** Long enough for a page to answer a press; some requests here never end. */
const SETTLE_MS = 2000;

const LIST = "/api/balance/x1000-pvp";
const STAFF_LIST = "/api/servers/admin/balance/x1000-pvp";
const REVIEWS = "/api/admin/workshop-reviews";
const WEAPON = "tf_weapon_bat";
const GOOD_REASON = "Tried it on a test server, it plays well.";
const EDITED = /^Edited/u;
const DAMAGE = /damage bonus/iu;
const LIST_PAGE = /\/workshop\/balance$/u;
const SUGGESTIONS = /\/suggestions$/u;

interface Suggestion {
	id: string;
	reason: string;
	status: string;
}

interface Review {
	accept: number;
	canVote: boolean;
	mine: boolean;
	outcome: string | null;
	required: number;
	revision: number;
	status: string;
}

const attributes = (damage: string) => [
	{ name: "fire rate bonus", value: "0.4" },
	{ name: "damage bonus", value: damage },
];

/** Pictures of the page as it is, on a phone and on a desktop, dark and light. */
async function look(page: Page, info: TestInfo, what: string) {
	if (!SHOTS) {
		return;
	}
	for (const size of SIZES) {
		await page.setViewportSize(size);
		await quietNetwork(page, SETTLE_MS);
		for (const theme of THEMES) {
			await page.evaluate((name) => {
				const root = document.documentElement;
				root.classList.remove("light", "dark");
				root.classList.add(name);
				root.style.colorScheme = name;
			}, theme);
			await page.waitForTimeout(THEME_MS);
			await info.attach(`${what}-${size.width}-${theme}.png`, {
				body: await page.screenshot({ fullPage: true }),
				contentType: "image/png",
			});
		}
	}
}

test("a change is suggested with old and new in view, and voted on (#1870)", async ({
	browser,
}, info) => {
	test.setTimeout(180_000);
	const author = await openSession(browser, "user");
	const voter = await openSession(browser, "user2");
	await Promise.all([author, voter].map(({ api }) => clearRewards(api)));
	const { page } = author;

	await page.goto("/workshop/balance/new");
	await expect(
		page.getByRole("button", { name: "Pick a weapon" })
	).toBeVisible();
	await look(page, info, "suggest-start");

	await page.goto(`/workshop/balance/new?weapon=${WEAPON}`);
	const send = page.getByRole("button", { name: "Open it to votes" });
	await quietNetwork(page, SETTLE_MS);
	await expect(page.getByText("As it is now")).toBeVisible();
	await expect(send).toBeDisabled();
	await page
		.getByRole("textbox", { name: DAMAGE })
		.first()
		// Another try must not suggest the same change again.
		.fill(String(8 + info.retry));
	await expect(page.getByText("Before and after your change")).toBeVisible();
	// The weapon's open votes, further down, have such a list too.
	await expect(
		page
			.getByRole("region", { name: "The change" })
			.getByRole("list", { name: "Changed stats" })
	).toBeVisible();
	await page.getByLabel("Why should it change?").fill(`Too weak ${runId()}`);
	await look(page, info, "suggest-form");
	const sent = page.waitForResponse(
		(answer) =>
			answer.request().method() === "POST" && SUGGESTIONS.test(answer.url())
	);
	await send.click();
	const { id } = (await (await sent).json()) as Suggestion;
	// Back on the list, with the new vote in it (#2015).
	await page.waitForURL(LIST_PAGE);
	await expect(
		page.locator(`main a[href$="/workshop/balance/${id}"]`).first()
	).toBeVisible();

	await voter.page.goto(`/workshop/balance/${id}`);
	const agree = voter.page.getByRole("button", { exact: true, name: "For" });
	await quietNetwork(voter.page, SETTLE_MS);
	await agree.click();
	await expect(voter.page.getByText("You voted for it.")).toBeVisible();
	await expect(agree).toHaveAttribute("aria-pressed", "true");
	await look(voter.page, info, "suggestion-voted");

	// The list and the weapon's own page both have the vote.
	for (const [what, path] of [
		["balance-list", "/workshop/balance"],
		["balance-weapon", `/workshop/balance/weapon/x1000-pvp/${WEAPON}`],
	] as const) {
		await voter.page.goto(path);
		await expect(
			voter.page.locator(`main a[href$="/workshop/balance/${id}"]`).first()
		).toBeVisible();
		await look(voter.page, info, what);
	}

	const back = await author.api.send(
		"DELETE",
		`/api/balance/suggestions/${id}`
	);
	expect(back.status).toBeLessThan(300);
	await Promise.all([author, voter].map(({ context }) => context.close()));
});

test("a player edits their suggestion and takes it back (#1825)", async ({
	browser,
}, info) => {
	test.setTimeout(120_000);
	const { api, context, page } = await openSession(browser, "user");
	await clearRewards(api);
	const { version } = (await api.get<{ version: number }>(LIST)).body;
	const made = await api.send<Suggestion>("POST", `${LIST}/suggestions`, {
		attributes: attributes("7"),
		base: version,
		id: WEAPON,
		reason: `Too strong ${runId()}`,
	});
	expect(made.status).toBe(200);
	const { id } = made.body;
	const read = async () =>
		(await api.get<Suggestion>(`/api/balance/suggestions/${id}`)).body;
	const takeBack = page.getByRole("button", { exact: true, name: "Take back" });

	await page.goto(`/workshop/balance/${id}`);
	await expect(takeBack).toBeVisible();
	await look(page, info, "suggestion-own");

	const why = page.getByLabel("Why should it change?");
	await clickUntil(page.getByRole("link", { exact: true, name: "Edit" }), why);
	const reason = `Still too strong ${runId()}`;
	await why.fill(reason);
	await look(page, info, "suggestion-edit");
	await page.getByRole("button", { name: "Save the edit" }).click();
	await expect(page.getByText(EDITED).first()).toBeVisible();
	expect((await read()).reason).toBe(reason);
	await look(page, info, "suggestion-edited");

	await takeBack.click();
	await page.getByRole("button", { name: "Take it back" }).click();
	await expect(takeBack).toBeHidden();
	expect((await read()).status).not.toBe("open");
	await look(page, info, "suggestion-taken-back");
	await context.close();
});

test("a weapon change needs two other staff members (#1824)", async ({
	browser,
}, info) => {
	test.setTimeout(180_000);
	const admin = await openSession(browser, "admin");
	const mod = await openSession(browser, "mod");
	const last = await openSession(browser, "modNew");
	await Promise.all([admin, mod, last].map(({ api }) => clearRewards(api)));
	const live = async () =>
		(await admin.api.get<{ version: number }>(LIST)).body.version;
	const base = await live();

	const proposed = await admin.api.send<{ reviewId: string }>(
		"POST",
		STAFF_LIST,
		{
			base,
			changes: [{ attributes: attributes("6"), id: WEAPON }],
			note: `Bat ${runId()}`,
		}
	);
	expect(proposed.status).toBe(201);
	const id = proposed.body.reviewId;
	const href = `/admin/workshop-reviews/${id}`;
	const read = async ({ api }: Session) =>
		(await api.get<Review>(`${REVIEWS}/${id}`)).body;
	const { revision } = await read(admin);
	const vote = ({ api }: Session) =>
		api.send("POST", `${REVIEWS}/${id}/vote`, {
			choice: "accept",
			reason: GOOD_REASON,
			revision,
		});

	// Its creator has no say, on the page and in the API.
	expect((await vote(admin)).status).toBe(403);
	expect(await read(admin)).toMatchObject({
		accept: 0,
		canVote: false,
		mine: true,
		required: 2,
	});
	await admin.page.goto(href);
	await expect(admin.page.getByText("This one is yours")).toBeVisible();
	await expect(
		admin.page.getByRole("button", { exact: true, name: "Accept" })
	).toHaveCount(0);
	await look(admin.page, info, "vote-creator");

	// The others are told, and find it in the list.
	const link = mod.page.locator(`main a[href$="${id}"]`).first();
	await mod.page.goto("/notifications");
	await expect(link).toBeVisible();
	await look(mod.page, info, "vote-notification");
	await mod.page.goto("/admin/workshop-reviews");
	await expect(link).toBeVisible();
	const card = mod.page.locator("main li", {
		has: mod.page.locator(`a[href$="${id}"]`),
	});
	await card.scrollIntoViewIfNeeded();
	await expect(
		card.getByText("damage", { exact: false }).first()
	).toBeVisible();
	await look(mod.page, info, "vote-list");

	// The change and the vote are on its card (#2002). One vote is not enough.
	await card.getByRole("button", { exact: true, name: "Accept" }).click();
	await card.getByLabel("Reason").fill(GOOD_REASON);
	await look(mod.page, info, "vote-form");
	await card.getByRole("button", { exact: true, name: "Send vote" }).click();
	await expect(card.getByText("You voted accept")).toBeVisible();
	expect(await read(mod)).toMatchObject({ accept: 1, status: "open" });
	expect(await live()).toBe(base);
	await look(mod.page, info, "vote-one-of-two");

	// The last vote, sent twice at the same moment, accepts it once.
	const sent = await Promise.all([vote(last), vote(last)]);
	expect(sent.filter(({ status }) => status === 200)).toHaveLength(1);
	expect(await read(mod)).toMatchObject({
		accept: 2,
		outcome: "accepted",
		status: "closed",
	});
	expect(await live()).toBe(base + 1);
	await mod.page.goto(href);
	await expect(
		mod.page.getByText("Accepted", { exact: true }).first()
	).toBeVisible();
	await look(mod.page, info, "vote-accepted");

	const back = await admin.api.send("POST", `${STAFF_LIST}/rollback`, {
		base: base + 1,
		to: base,
	});
	expect(back.status).toBe(200);
	await Promise.all([admin, mod, last].map(({ context }) => context.close()));
});
