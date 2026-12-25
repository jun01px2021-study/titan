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
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter } from "./kit";
import {
	bring,
	cardWith,
	expectNoFaults,
	giveGems,
	MINUTES,
	misfits,
	once,
	personOf,
	press,
	STAFF,
	type StaffRole,
	shoot,
} from "./staff-kit";

// In order: the tests share what waits, and the last one votes.
test.describe.configure({ mode: "default" });

const REASON = "Checked the demo and the reports with another staff member.";
const APPEAL =
	"My brother played on my account that evening. Please look again.";
/** Two demo players with no staff role: Griefer Gus has a report against him. */
const BANNED = "u33";
const APPELLANT = "u34";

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

async function sendMission(api: Api, title: string): Promise<void> {
	giveGems(ROLE_USERS.user);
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
async function makeCases(browser: Browser): Promise<Case[]> {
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
			card: mission,
			name: "vote-on-mission",
			path: "/admin/workshop-reviews",
			shows: ["Mission"],
		},
		{
			buttons: ["Accept", "Decline"],
			// The player's own words come with the rest of the card, once on screen.
			card: "Balance suggestion",
			name: "vote-on-weapon-vote",
			path: "/admin/workshop-reviews",
			shows: [weapon],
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

const openCases = (browser: Browser) => once("cases", () => makeCases(browser));

/** The whole case and its buttons in the list; what does not fit. */
async function see(
	page: Page,
	role: StaffRole,
	{ buttons, card: words, name, path, shows }: Case
): Promise<string[]> {
	await page.goto(path);
	const card = cardWith(page, words);
	const [shown = words] = shows;
	await bring(card, card.getByText(shown).first());
	for (const text of shows) {
		await expect(card.getByText(text).first()).toBeVisible(SLOW);
	}
	// The demo's admin gave this ban, and nobody votes on their own.
	const own = role === "admin" && name === "ban-votes";
	if (own) {
		await expect(card.getByText("you issued the ban").first()).toBeVisible(
			SLOW
		);
	}
	const answers = own ? [] : buttons;
	for (const button of answers) {
		await expect(press(card, button).first()).toBeVisible(SLOW);
	}
	const [first] = answers;
	const faults = await misfits(
		page,
		name,
		first ? press(card, first).first() : undefined
	);
	await shoot(page, `2002-${role}-${name}`, card);
	return faults;
}

for (const role of STAFF) {
	test(`${role} reviews: the other pages have the whole case and its buttons in the list`, async ({
		browser,
	}) => {
		test.setTimeout(20 * MINUTES);
		const cases = await openCases(browser);
		const { page } = await enter(browser, role);
		const faults: string[] = [];
		for (const one of cases) {
			await test.step(one.name, async () => {
				try {
					faults.push(...(await see(page, role, one)));
				} catch (error) {
					// One broken page must not hide what is wrong with the others.
					faults.push(`${one.name}: ${String(error).split("\n")[0]}`);
				}
			});
		}
		expectNoFaults(faults);
	});
}

test("mod reviews: a vote on a ban without leaving the list", async ({
	browser,
}) => {
	test.setTimeout(10 * MINUTES);
	await openCases(browser);
	const { page } = await enter(browser, "mod");
	await page.goto("/admin/ban-reviews");
	const card = cardWith(page, "Ban of Griefer Gus");
	await bring(card, press(card, "Keep the ban"));
	await press(card, "Keep the ban").click();
	await card.getByLabel("Reason").fill(REASON);
	await press(card, "Send vote").click();
	await expect(press(card, "Votes and reasons (1)")).toBeVisible(SLOW);
	await expect(page).toHaveURL("/admin/ban-reviews");
	await shoot(page, "2002-mod-ban-vote-sent", card);
});
