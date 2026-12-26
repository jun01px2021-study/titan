// What a player typed in one chat is still there after a look at another one
// (#2284), and the owner of a group takes an invite back on the page.
import { expect, type Page, test } from "@playwright/test";

import { type Api, clickUntil, me, openSession, runId } from "./helpers";

const SLOW = { timeout: 30_000 };
const MEMBER_COUNT = /^\d+ players?$/;

const writeTo = async (api: Api, steamId: string, text: string) => {
	const sent = await api.send("POST", `/api/social/messages/${steamId}`, {
		text,
	});
	expect(sent.status).toBeLessThan(300);
};

const box = (page: Page, name: string) =>
	page.getByLabel(`Message to ${name}`, { exact: true });

/** Types once the page runs: the Send button is its answer to the text. */
async function typeIn(page: Page, name: string, text: string) {
	await expect(async () => {
		await box(page, name).fill("");
		await box(page, name).fill(text);
		await expect(
			page.getByRole("button", { name: "Send message" })
		).toBeVisible({ timeout: 2000 });
	}).toPass(SLOW);
}

test("unsent text stays with its chat", async ({ browser }) => {
	test.setTimeout(120_000);
	const { api, page } = await openSession(browser, "user");
	const other = await openSession(browser, "user2");
	const third = await openSession(browser, "admin");
	const [one, two] = await Promise.all([me(other.api), me(third.api)]);
	const id = runId();
	await writeTo(api, one.profile.steamId, `hello ${id}`);
	await writeTo(api, two.profile.steamId, `hello ${id}`);
	const go = (steamId: string) =>
		page
			.locator(`a[href="/messages/${steamId}"]`)
			.filter({ visible: true })
			.first()
			.click(SLOW);

	await page.goto(`/messages/${one.profile.steamId}`);
	await typeIn(page, one.user.name, `for one ${id}`);
	await go(two.profile.steamId);
	await expect(box(page, two.user.name)).toHaveValue("", SLOW);
	await typeIn(page, two.user.name, `for two ${id}`);
	await go(one.profile.steamId);
	await expect(box(page, one.user.name)).toHaveValue(`for one ${id}`, SLOW);
	await go(two.profile.steamId);
	await expect(box(page, two.user.name)).toHaveValue(`for two ${id}`, SLOW);
});

test("the owner of a group takes an invite back", async ({ browser }) => {
	test.setTimeout(120_000);
	const { api, page } = await openSession(browser, "user");
	const friend = await openSession(browser, "user2");
	const { profile, user } = await me(friend.api);
	const groups = "/api/social/group-chats";
	const started = await api.send<{ added: string[]; id: string }>(
		"POST",
		groups,
		{ name: `Night ${runId()}`, players: [profile.steamId] }
	);
	expect(started.status).toBeLessThan(300);
	const { added, id } = started.body;
	if (added.length > 0) {
		// Who left a group is asked before they are in it again.
		await friend.api.send("POST", `${groups}/${id}/leave`);
		await api.send("POST", `${groups}/${id}/members`, {
			players: [profile.steamId],
		});
	}
	const invites = async () => {
		const { body } = await friend.api.get<{ invites: { id: string }[] }>(
			groups
		);
		return body.invites.some((invite) => invite.id === id);
	};
	expect(await invites()).toBe(true);

	await page.goto(`/messages/group/${id}`);
	const takeBack = page.getByRole("button", {
		name: `Take back the invite of ${user.name}`,
	});
	await clickUntil(page.getByRole("button", { name: MEMBER_COUNT }), takeBack);
	await takeBack.click();
	await expect(takeBack).toHaveCount(0, SLOW);
	expect(await invites()).toBe(false);
});
