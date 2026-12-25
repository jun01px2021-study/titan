// The other pages where staff review something (#2002): missions, weapon votes,
// emotes, reports, creator videos, ban votes and ban appeals each show the
// whole case and its buttons in the list. As a moderator, an admin and root, on
// a phone, a tablet and a desktop, light and dark. Only on the demo site.
import {
	newBot,
	newMission,
	newWave,
	newWaveSpawn,
} from "@hype/contracts/mvm/mission";
import { exportPop } from "@hype/contracts/mvm/pop-export";
import { type Browser, expect, type Page, test } from "@playwright/test";

import { DEMO_CDN, ROLE_USERS } from "../env";
import { type Api, runId } from "../flows/helpers";
import { DESKTOP, PHONE, shoot as shootPage } from "../new-marks/kit";
import { loadSeedIds } from "../routes";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter } from "./kit";

const SIZES = [PHONE, { height: 1180, width: 820 }, DESKTOP];
const REASON = "Checked the demo and the reports with another staff member.";
const APPEAL =
	"My brother played on my account that evening. Please look again.";
/** Two demo players with no staff role: Griefer Gus has a report against him. */
const BANNED = "u33";
const APPELLANT = "u34";

/** A mission goes to staff only from a maker with ten gems. */
const GIVE_GEMS = `
	await db.ProfileModel.updateOne({ userId: user._id }, { $max: { gems: 10 } });
`;
/** As if the week of votes were over and players were for it. */
const PASS_VOTE = `
	const { openSuggestionReview } = await import(
		"./src/services/balance/suggestion-decisions"
	);
	const { withTransaction } = await import("@hype/db/lib/tx");
	await withTransaction(async (session) => {
		const doc = await db.BalanceSuggestionModel.findOneAndUpdate(
			{ _id: process.env.ID },
			{ $set: { downvotes: 2, status: "passed", upvotes: 14 } },
			{ new: true, session }
		);
		await openSuggestionReview(doc, new Date(), session);
	});
`;
/** What the ban page does: a banned player has no session to send it with. */
const SEND_APPEAL = `
	const { createBanAppeal } = await import("./src/services/support/ban-appeals");
	await createBanAppeal(
		{ name: "Spammer Steve", steamId: user.steamId, userId: String(user._id) },
		process.env.MESSAGE
	);
`;

interface Case {
	/** The buttons staff decide with, on the card itself. */
	buttons: readonly string[];
	/** The words that tell its card from the others. */
	card: string;
	name: string;
	path: string;
	/** What the case is about: on the card, not a page further. */
	shows: readonly string[];
}

const personOf = (key: string): string => {
	const person = loadSeedIds().people.find((one) => one.key === key);
	if (!person) {
		throw new Error(`no demo player ${key}`);
	}
	return person.id;
};

async function sendMission(api: Api, title: string): Promise<void> {
	inDatabase("give gems", GIVE_GEMS, { KEY: ROLE_USERS.user });
	const pop = exportPop({
		...newMission(),
		waves: [
			{ ...newWave(), spawns: [{ ...newWaveSpawn(), spawner: newBot() }] },
		],
	});
	const missions = "/api/tf2/creations/missions";
	const { slug } = await write<{ slug: string }>(api, "POST", missions, {
		name: title,
		payload: {
			map: "mvm_decoy",
			needsRafmod: false,
			pop,
			schemaVersion: 1,
			waves: 1,
		},
		visibility: "private",
	});
	await write(api, "POST", `${missions}/${slug}/submission`, {
		allowCopy: true,
		description: "Robots come at night.",
		screenshots: [],
		tags: ["night"],
		thumbnail: `${DEMO_CDN}/avatars/00.svg`,
		tier: "expert",
		title,
	});
}

async function suggestWeapon(api: Api, reason: string): Promise<void> {
	const list = "/api/balance/x1000-pvp";
	const { body } = await api.get<{ version: number }>(list);
	const { id } = await write<{ id: string }>(
		api,
		"POST",
		`${list}/suggestions`,
		{
			attributes: [{ name: "damage bonus", value: "7" }],
			base: body.version,
			id: "tf_weapon_bat",
			reason,
		}
	);
	inDatabase("pass the vote", PASS_VOTE, { ID: id, KEY: ROLE_USERS.user });
}

/** One waiting case for each page; the report and the video are demo data. */
async function openCases(browser: Browser): Promise<Case[]> {
	const run = runId();
	const mission = `Night shift ${run}`;
	const weapon = `Too weak against giants ${run}`;
	const emote = `gg${run}`;
	const [player, other, staff] = await Promise.all([
		enter(browser, "user"),
		enter(browser, "user2"),
		enter(browser, "modNew"),
	]);
	await sendMission(player.api, mission);
	await suggestWeapon(player.api, weapon);
	await write(other.api, "POST", "/api/chat/emotes", {
		description: "For the end of a match",
		image: `${DEMO_CDN}/emotes/00.svg`,
		name: emote,
	});
	// A long ban opens a staff vote; the short one waits for its appeal.
	for (const [key, expiresInDays] of [
		[BANNED, 30],
		[APPELLANT, 3],
	] as const) {
		await write(staff.api, "POST", `/api/admin/users/${personOf(key)}/ban`, {
			expiresInDays,
			reason: `Aimbot, seen by two staff members ${run}`,
		});
	}
	inDatabase("send an appeal", SEND_APPEAL, {
		KEY: APPELLANT,
		MESSAGE: APPEAL,
	});
	await Promise.all(
		[player, other, staff].map(({ context }) => context.close())
	);
	return [
		{
			buttons: ["Accept", "Decline"],
			card: mission,
			name: "missions",
			path: "/admin/mission-submissions",
			shows: ["Robots come at night."],
		},
		{
			buttons: ["Accept", "Decline"],
			card: weapon,
			name: "weapon-votes",
			path: "/admin/servers/balance/x1000-pvp/suggestions",
			shows: ["Staff vote"],
		},
		{
			buttons: [`Approve ${emote}`, `Reject ${emote}`],
			card: `:${emote}:`,
			name: "emotes",
			path: "/emotes",
			shows: ["For the end of a match"],
		},
		{
			buttons: ["Reply", "Close report"],
			card: "Aimbotting on MvM",
			name: "reports",
			path: "/admin/reports",
			shows: ["Griefer Gus"],
		},
		{
			buttons: ["Approve sponsorship", "Reject"],
			card: "Video of Ubersaw Uli",
			name: "creator-videos",
			path: "/admin/sponsorships",
			shows: [],
		},
		{
			buttons: ["Keep the ban", "Lift the ban"],
			card: "Ban of Griefer Gus",
			name: "ban-votes",
			path: "/admin/ban-reviews",
			shows: [run, "Aimbotting on MvM"],
		},
		{
			buttons: [],
			card: "of Spammer Steve",
			name: "ban-appeals",
			path: "/admin/ban-appeals",
			shows: [run, APPEAL],
		},
	];
}

const cardOf = (page: Page, words: string) =>
	page
		.getByRole("main")
		.first()
		.getByRole("listitem")
		.filter({ hasText: words })
		.first();

/** Nothing sits off the side of a phone. */
async function expectFits(page: Page): Promise<void> {
	await page.setViewportSize(PHONE);
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					document.documentElement.scrollWidth -
					document.documentElement.clientWidth
			)
		)
		.toBeLessThanOrEqual(0);
	await page.setViewportSize(DESKTOP);
}

test("every review page has the whole case and its buttons in the list", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	const cases = await openCases(browser);
	for (const role of ["mod", "admin", "root"] as const) {
		const { context, page } = await enter(browser, role);
		for (const { buttons, card: words, name, path, shows } of cases) {
			await test.step(`${role}: ${name}`, async () => {
				await page.goto(path);
				const card = cardOf(page, words);
				await card.scrollIntoViewIfNeeded(SLOW);
				for (const text of shows) {
					await expect(card.getByText(text).first()).toBeVisible(SLOW);
				}
				// The demo's admin gave this ban, and nobody votes on their own.
				const own = role === "admin" && name === "ban-votes";
				if (own) {
					await expect(
						card.getByText("you issued the ban").first()
					).toBeVisible(SLOW);
				}
				for (const button of own ? [] : buttons) {
					await expect(
						card.getByRole("button", { exact: true, name: button }).first()
					).toBeVisible(SLOW);
				}
				await expectFits(page);
				await shootPage(page, `2002-${role}-${name}`, SIZES, {
					at: card,
					suite: "design-proof",
				});
			});
		}
		await context.close();
	}

	await test.step("a moderator votes on a ban without leaving the list", async () => {
		const { context, page } = await enter(browser, "mod");
		await page.goto("/admin/ban-reviews");
		const card = cardOf(page, "Ban of Griefer Gus");
		await card.scrollIntoViewIfNeeded(SLOW);
		await card
			.getByRole("button", { exact: true, name: "Keep the ban" })
			.click(SLOW);
		await card.getByLabel("Reason").fill(REASON);
		await card.getByRole("button", { exact: true, name: "Send vote" }).click();
		await expect(
			card.getByRole("button", { exact: true, name: "Votes and reasons (1)" })
		).toBeVisible(SLOW);
		await expect(page).toHaveURL("/admin/ban-reviews");
		await shootPage(page, "2002-mod-ban-vote-sent", SIZES, {
			at: card,
			suite: "design-proof",
		});
		await context.close();
	});
});
