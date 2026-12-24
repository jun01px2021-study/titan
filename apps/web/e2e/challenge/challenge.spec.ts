// "Challenge now" (#1894), as a demo player sees it from a contract that only
// counts on one mission, once on a desktop and once on a phone: in line while
// the only server is busy, the server that changes once it is empty, the way
// there, a place nobody took, a map that does not load, and the game. The game
// server is a demo one registered here; this file plays its part over the
// plugin's own routes and no game starts. It leaves that server behind, so it
// runs alone and is no part of a full run.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { expect, type Locator, type Page, test } from "@playwright/test";

import { BASE_URL, ROLE_USERS, SCREENSHOT_DIR, WEB_DIR } from "../env";
import { forceTheme } from "../fixtures";
import {
	type Api,
	clearRewards,
	me,
	openSession,
	runId,
	type Session,
} from "../flows/helpers";
import { inDatabase } from "../two-step/kit";

const SHOTS = join(SCREENSHOT_DIR, "challenge");
const MISSION = "mvm_decoy_advanced2";
const TARGET = {
	gamemodes: { any: [], none: [] },
	kind: "rule",
	maps: { any: [{ match: "exact", pattern: MISSION }], none: [] },
};
const STRANGER = "76561198900000011";
/** The plugin reports more often than this; a report also ends no wait. */
const REPORT_EVERY_MS = 8000;
const PATIENCE = { timeout: 120_000 };

const SECOND = /You are number 2 in line/;
const NEXT = /You get the next one/;
const LOADING = /^Loading /;
const READY = /is ready$/;
/** On a desktop the site connects by itself, a phone cannot start the game. */
const KEPT = /your place is kept for|open Titan on your PC within/;
const FREE_AGAIN = /is free again$/;
const NOT_STARTED = /did not start$/;
const COMMAND = /^sm_challenge_load ([0-9a-f]{12}) \d{10} mvm_decoy (\S+)$/;
const CONTRACT_ID = /contract=([0-9a-f]{24})/;

/** The contract's task counts on the one mission alone. */
const ASK_FOR_MISSION = `
	const contract = await db.ContractModel.findOne({ name: process.env.NAME });
	const any = [{ match: "exact", pattern: process.env.MISSION }];
	await db.ContractTaskModel.updateMany(
		{ contractId: contract._id, runId: null },
		{ $set: { filter: { maps: { any }, v: 1 } } }
	);
	console.log("contract=" + contract._id);
`;
/** As if nobody came for four minutes. */
const LET_TIME_PASS = `
	await db.ChallengeNowModel.updateOne(
		{ userId: user._id },
		{ $set: { reservedUntil: new Date(0) } }
	);
`;
/** As if two other servers could not load it before. */
const LAST_SERVER = `
	await db.ChallengeNowModel.updateOne(
		{ userId: user._id },
		{ $set: { failures: 2 } }
	);
`;

interface Player {
	contract: string;
	key: string;
	press: (target: Locator) => Promise<void>;
	session: Session;
	size: { height: number; width: number };
	view: "desktop" | "phone";
}

const bar = (page: Page) => page.getByRole("region", { name: "Challenge now" });
const button = (on: Locator, name: string) => on.getByRole("button", { name });

const stateOf = async (api: Api) =>
	(await api.get<{ state: string }>("/api/servers/challenge")).body.state;

async function shoot({ session: { page }, view }: Player, name: string) {
	await page.waitForTimeout(600);
	await page.screenshot({
		animations: "disabled",
		path: join(SHOTS, `${name}-${view}.png`),
	});
}

/** A demo MvM server on mvm_decoy, with the plugin's part of the talk. */
async function gameServer(staff: Session) {
	const made = await staff.api.send<{ token: string }>(
		"POST",
		"/api/servers/admin/registry",
		{
			address: `203.0.113.52:${27_100 + (Date.now() % 800)}`,
			region: "SEA",
			tags: ["mvm"],
		}
	);
	expect(made.status, JSON.stringify(made.body)).toBe(201);
	const headers = {
		authorization: `Bearer ${made.body.token}`,
		origin: BASE_URL,
	};
	const { request } = staff.context;
	let now = { mission: "", steamIds: [STRANGER] };

	const report = async (next: Partial<typeof now> = {}) => {
		now = { ...now, ...next };
		const res = await request.post("/api/game/v1/heartbeat", {
			data: {
				hostname: "MvM Walk #1",
				map: "mvm_decoy",
				mission: now.mission,
				playerList: now.steamIds.map((steamId) => ({
					class: 3,
					sessionTime: 60,
					steamId,
					team: 2,
				})),
				players: now.steamIds.length,
				slots: 10,
			},
			headers,
		});
		expect(res.status(), await res.text()).toBe(200);
	};
	/** Keeps reporting until the player's page shows it. */
	const until = (shown: Locator) =>
		expect(async () => {
			await report();
			await expect(shown).toBeVisible({ timeout: REPORT_EVERY_MS });
		}).toPass(PATIENCE);
	/** Takes the one command there is and answers it with `word`. */
	const answer = async (word: string) => {
		const res = await request.get("/api/game/v1/rcon", { headers });
		const { items } = (await res.json()) as {
			items: { command: string; id: string }[];
		};
		const asked = items.flatMap(({ command, id }) => {
			const parts = COMMAND.exec(command);
			return parts ? [{ id, mission: parts[2], request: parts[1] }] : [];
		});
		expect(asked).toHaveLength(1);
		expect(asked[0]?.mission).toBe(MISSION);
		const said = await request.post(`/api/game/v1/rcon/${asked[0]?.id}`, {
			data: { response: `[challenge] ${asked[0]?.request} ${word}\n` },
			headers,
		});
		expect(said.status(), await said.text()).toBe(200);
	};
	return { answer, report, until };
}

/** A running contract for this player that asks for the mission. */
async function takeContract({ contract, key, session: { api } }: Player) {
	execFileSync(
		"bun",
		["src/scripts/test-contract.ts", "--user", key, "--name", contract],
		{
			cwd: join(WEB_DIR, "..", "server"),
			encoding: "utf8",
			env: { ...process.env, HYPE_TEST_SESSIONS: "true" },
		}
	);
	const said = inDatabase("ask for a mission", ASK_FOR_MISSION, {
		KEY: key,
		MISSION,
		NAME: contract,
	});
	const id = CONTRACT_ID.exec(said)?.[1];
	const taken = await api.send(
		"POST",
		`/api/progression/hub/contracts/${id}/take`
	);
	expect(taken.status, JSON.stringify(taken.body)).toBe(200);
}

/** The contracts page with the button (the server lists are kept a while). */
async function openContract({ contract, session, size }: Player) {
	const { api, page } = session;
	const card = page
		.getByRole("region", { name: "Your contracts" })
		.getByRole("article", { name: contract });
	await page.setViewportSize(size);
	await clearRewards(api);
	await forceTheme(page, "dark");
	await expect(async () => {
		await page.goto("/contracts/market");
		await expect(button(card, "Challenge now")).toBeVisible({
			timeout: 15_000,
		});
	}).toPass(PATIENCE);
	return card;
}

/** Every state one player can see, from the press to the game. */
async function walk(
	player: Player,
	rival: Api,
	{ answer, report, until }: Awaited<ReturnType<typeof gameServer>>
) {
	const { key, press, session } = player;
	const { api, page } = session;
	const says = (text: RegExp) => bar(page).getByText(text);

	// 1. Somebody plays on the only server: the player waits in line, behind
	// one who asked before, and gets on once that one leaves.
	await report({ mission: "", steamIds: [STRANGER] });
	const card = await openContract(player);
	await shoot(player, "01-contract");
	const first = await rival.send("POST", "/api/servers/challenge", {
		target: TARGET,
		title: "Rival",
	});
	expect(first.status, JSON.stringify(first.body)).toBe(200);
	await press(button(card, "Challenge now"));
	await expect(says(SECOND)).toBeVisible();
	await shoot(player, "02-in-line");
	await rival.send("POST", "/api/servers/challenge/leave");
	await until(says(NEXT));
	await expect(button(card, "Cancel challenge")).toBeVisible();

	// 2. The server is empty: it is told once, changes, and is ready.
	await report({ steamIds: [] });
	await until(says(LOADING));
	await shoot(player, "03-changing");
	await answer("changing");
	await report({ mission: "advanced2" });
	await until(says(READY));
	await shoot(player, "04-ready");
	await until(says(KEPT));
	await shoot(player, "05-connecting");
	await page.reload();
	await until(says(KEPT));

	// 3. Nobody comes: the server is given back.
	inDatabase("let the time pass", LET_TIME_PASS, { KEY: key });
	await until(says(FREE_AGAIN));
	await shoot(player, "06-expired");
	await press(button(bar(page), "Close"));
	await expect(bar(page)).toBeHidden();

	// 4. The map does not load on the third server in a row.
	await report({ mission: "" });
	await press(button(card, "Challenge now"));
	await until(says(LOADING));
	inDatabase("two servers failed before", LAST_SERVER, { KEY: key });
	await answer("refused");
	await until(says(NOT_STARTED));
	await shoot(player, "07-failed");

	// 5. Once more, and into the game: the request is done.
	await press(button(bar(page), "Try again"));
	await until(says(LOADING));
	await answer("changing");
	await report({ mission: "advanced2" });
	await until(says(READY));
	const { profile } = await me(api);
	await report({ steamIds: [profile.steamId] });
	await expect(bar(page)).toBeHidden({ timeout: 30_000 });
	expect(await stateOf(api)).toBe("idle");
}

test.beforeAll(() => {
	mkdirSync(SHOTS, { recursive: true });
});

test("a contract's mission, from the press to the game (#1894)", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	// Nothing here may ever touch a real server: a local site, a seeded one.
	expect(["127.0.0.1", "localhost"]).toContain(new URL(BASE_URL).hostname);
	const staff = await openSession(browser, "admin");
	const run = runId();
	const desktop: Player = {
		contract: `Decoy Desk ${run}`,
		key: ROLE_USERS.user,
		press: (target) => target.click(),
		session: await openSession(browser, "user"),
		size: { height: 900, width: 1440 },
		view: "desktop",
	};
	const phone: Player = {
		contract: `Decoy Phone ${run}`,
		key: ROLE_USERS.user2,
		press: (target) => target.tap(),
		session: await openSession(browser, "user2", { touch: true }),
		size: { height: 844, width: 390 },
		view: "phone",
	};
	const server = await gameServer(staff);
	await takeContract(desktop);
	await takeContract(phone);

	await walk(desktop, phone.session.api, server);
	await walk(phone, desktop.session.api, server);

	await Promise.all(
		[staff, desktop.session, phone.session].map(({ context }) =>
			context.close()
		)
	);
});
