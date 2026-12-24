// Party invites (#494) on a desktop and a phone: a player opens a party and
// invites another one, who gets a notification with "Join on Steam" (a party
// is joined by adding its leader on Steam; the site keeps no other answer).
// The game server the invited player is on gets the invite once.
import { expect, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS } from "../env";
import { type Api, me, openSession, runId } from "../flows/helpers";
import { inDatabase } from "../two-step/kit";
import {
	expectPlace,
	onlyLocal,
	openScreen,
	pressToOpen,
	SLOW,
	write,
} from "./kit";

const BOARD = /\/servers\/parties(?:\?|$)/;
/** The leader invites one player from a desktop and one from a phone. */
const WALKS = [
	{ role: "user2", width: "desktop" },
	{ role: "modNew", width: "phone" },
] as const;

/** The player of KEY joined the server SERVER_ID a moment ago. */
const JOIN_SERVER = `
	const now = new Date();
	await db.GamePresenceModel.updateOne(
		{ installId: "e2e-party", sessionId: "e2e-party:" + process.env.SERVER_ID },
		{
			$set: {
				endedAt: null,
				lastSeenAt: now,
				serverId: process.env.SERVER_ID,
				steamId: user.steamId,
				userId: user._id,
			},
			$setOnInsert: { startedAt: now },
		},
		{ upsert: true }
	);
`;

interface Notice {
	actor: { steamId: string } | null;
	message: string;
	read: boolean;
	type: string;
}
interface Revs {
	notices?: { data: unknown; kind: string; steamId: string }[];
}

/** The invites to the party `title` among a player's notifications. */
async function invites(api: Api, title: string): Promise<Notice[]> {
	const res = await api.get<{ items: Notice[] }>("/api/core/notifications");
	expect(res.status).toBe(200);
	return res.body.items.filter(
		({ message, type }) => type === "lfg.invite" && message.includes(title)
	);
}

test("a party invite reaches the player, on the site and in the game (#494)", async ({
	browser,
	request,
}) => {
	test.setTimeout(300_000);
	onlyLocal();
	const run = runId();
	const title = `Dustbowl night ${run}`;
	const admin = await openSession(browser, "admin");

	// 1. The invited player is on a game server, a new one of this test only.
	const { server, token } = await write<{
		server: { id: string };
		token: string;
	}>(admin.api, "POST", "/api/servers/admin/registry", {
		address: `party-${run}.example.com:27015`,
		region: "EU",
	});
	inDatabase("join a server", JOIN_SERVER, {
		KEY: ROLE_USERS.user2,
		SERVER_ID: server.id,
	});

	// 2. The leader opens a party.
	const desktop = await openScreen(browser, "user", "desktop");
	const leader = await me(desktop.api);
	const steamLink = `steam://friends/add/${leader.profile.steamId}`;
	await desktop.page.goto("/servers/parties/new");
	await expect(async () => {
		await desktop.page.locator("#party-title").fill(title);
		await desktop.page
			.locator("#party-description")
			.fill("Relaxed rounds, every class is welcome.");
		await desktop.page
			.getByRole("button", { exact: true, name: "Create party" })
			.click();
		await expect(desktop.page).toHaveURL(BOARD, { timeout: 15_000 });
	}).toPass({ timeout: 60_000 });
	await desktop.context.close();

	for (const { role, width } of WALKS) {
		const invited = await openScreen(browser, role, width);
		const guest = await me(invited.api);

		await test.step(`the leader invites ${role}, ${width}`, async () => {
			const screen = await openScreen(browser, "user", width);
			const { page } = screen;
			await page.goto(`/servers/parties?q=${leader.profile.steamId}`);
			const dialog = page.getByRole("dialog", { name: `Invite to ${title}` });
			await pressToOpen(
				screen,
				page.getByRole("button", { name: `Invite a player to ${title}` }),
				dialog
			);
			await dialog.getByLabel("Recipient").fill(guest.user.name);
			await screen.press(
				dialog.getByRole("button").filter({ hasText: guest.user.name }).first()
			);
			await expectPlace(dialog, width);
			await screen.shoot("party-invite-dialog");
			await screen.press(dialog.getByRole("button", { name: "Send invite" }));
			await expect(
				page
					.getByText(`Invite to "${title}" sent to ${guest.user.name}.`)
					.first()
			).toBeVisible(SLOW);

			// A second invite answers "already" and sends nothing.
			const again = await write<{ status: string }>(
				screen.api,
				"POST",
				"/api/chat/lfg/invites",
				{ steamId: guest.profile.steamId }
			);
			expect(again.status).toBe("already");
			await screen.context.close();
		});

		if (role === "user2") {
			await test.step("the game server gets it once", async () => {
				const ask = async (): Promise<Revs> => {
					const res = await request.post(
						`${BASE_URL}/api/game/v1/players/revs`,
						{
							data: { steamIds: [guest.profile.steamId] },
							headers: { authorization: `Bearer ${token}` },
						}
					);
					expect(res.status()).toBe(200);
					return await res.json();
				};
				const partyNotices = ({ notices = [] }: Revs) =>
					notices.filter(({ kind }) => kind === "party.invite");
				expect(partyNotices(await ask())).toEqual([
					expect.objectContaining({
						data: { from: leader.user.name, title },
						steamId: guest.profile.steamId,
					}),
				]);
				expect(partyNotices(await ask())).toEqual([]);
			});
		}

		await test.step(`${role} sees it and joins, ${width}`, async () => {
			const { api, page } = invited;
			const [notice, ...more] = await invites(api, title);
			expect(more).toEqual([]);
			expect(notice?.read).toBe(false);
			expect(notice?.actor?.steamId).toBe(leader.profile.steamId);
			expect(notice?.message).toBe(
				`${leader.user.name} invited you to join their party: "${title}"`
			);

			await page.goto("/notifications");
			const join = page.locator(`a[aria-label^="Join ${title}:"]`).first();
			await expect(join).toBeVisible(SLOW);
			await expect(join).toHaveText("Join on Steam");
			await expect(join).toHaveAttribute("href", steamLink);
			await join.evaluate((link) => link.scrollIntoView({ block: "center" }));
			await invited.shoot("party-invite-notice");

			// The answer: Steam opens at the leader, and the notice is read.
			await expect(async () => {
				await invited.press(join);
				await expect
					.poll(async () => (await invites(api, title))[0]?.read, {
						timeout: 5000,
					})
					.toBe(true);
			}).toPass({ timeout: 45_000 });

			// The notification leads to the party on the board, with the same link.
			await page.goto(`/servers/parties?q=${leader.profile.steamId}`);
			await expect(page.getByText(title).first()).toBeVisible(SLOW);
			await expect(
				page.locator(`a[aria-label^="Join ${title}:"]`).first()
			).toHaveAttribute("href", steamLink);
			await invited.context.close();
		});
	}
});
