// Staff see everything and decide in the list itself (#2002): every kind of the
// Item Designer and the demo's items with their picture, model, sound or text,
// balance changes with old and new, and community votes with their options and
// answers. As a moderator, an admin and root, on a phone, a tablet and a
// desktop, light and dark. Only on the demo site.
import { randomBytes, randomUUID } from "node:crypto";

import { encodeWavPcm16, sineWave } from "@hype/contracts/wav";
import {
	type DesignerKind,
	isSoundKind,
	outputSampleRate,
} from "@hype/contracts/workshop-designer";
import { type Browser, expect, type Page, test } from "@playwright/test";

import {
	SAMPLE_DESIGNS,
	sampleSeconds,
	TAG_WORDS,
} from "../../src/components/workshop/designer/design-fixtures";
import { BASE_URL } from "../env";
import { type Api, runId, type Session } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { MEDIA } from "../social-proof/picture-store";
import { inDatabase } from "../two-step/kit";
import { enter } from "./kit";
import {
	cardOf,
	enterAs,
	expectNoFaults,
	giveGems,
	MINUTES,
	misfits,
	once,
	press,
	STAFF,
	type StaffRole,
	shoot,
} from "./staff-kit";

// In order: the last walk decides what the others look at.
test.describe.configure({ mode: "default" });

const ITEMS = "/admin/workshop-reviews";
const VOTES = "/admin/workshop-reviews/votes";
const BALANCE = "/api/servers/admin/balance/x1000-pvp";
const REASON = "Tried it on a test server, it looks good.";
const VOTE = "Favourite Halloween item?";
const OPTIONS = ["Haunted Gift", "Halloween Chest", "Skull Charm"];
/** Demo players who send the designs: each may send ten things an hour. */
const SENDERS = ["u12", "u13", "u18", "u19"];

/** Waiting demo items with files: a title, and its name in a picture. */
const DEMO_ITEMS = [
	["Golden Wrench Trail", "item"],
	["The Tankbreaker (rocket launcher)", "weapon"],
	["mvm_ironworks", "map"],
] as const;

const STAR =
	'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#ffb347" d="M128 12l34 78 84 8-64 56 19 83-73-44-73 44 19-83-64-56 84-8z"/></svg>';

const titleOf = ({ label }: DesignerKind) => `Sample: ${label}`;

/** A beep the kind takes, uploaded the way the Item Designer does. */
async function uploadSound(
	{ context }: Session,
	kind: DesignerKind,
	hz: number
): Promise<string> {
	const seconds = sampleSeconds(kind);
	const rate = outputSampleRate(seconds);
	const wav = encodeWavPcm16(sineWave(seconds, rate, hz, 0.6), rate);
	const res = await context.request.post("/api/workshop/uploads/audio", {
		headers: { "idempotency-key": randomUUID(), origin: BASE_URL },
		multipart: {
			file: {
				buffer: Buffer.from(wav),
				mimeType: "audio/wav",
				name: "sound.wav",
			},
			kind: kind.id,
		},
	});
	expect(res.ok(), `${kind.id}: ${await res.text()}`).toBe(true);
	return ((await res.json()) as { id: string }).id;
}

/** The row of an uploaded picture, as services/media/uploads.ts stores it. */
const ADD_PICTURE = `
	await db.MediaUploadModel.create({
		animated: false,
		bytes: 1000,
		height: 256,
		key: "uploads/" + process.env.PICTURE + ".webp",
		type: "image/webp",
		userId: user._id,
		width: 256,
	});
`;

/**
 * A picture of the player's own. Only its row: the bucket of the walks has one
 * port, and staff-gallery.spec.ts may be using it at the same time.
 */
function addPicture(key: string): string {
	const id = randomBytes(16).toString("hex");
	inDatabase("add a picture", ADD_PICTURE, { KEY: key, PICTURE: id });
	return id;
}

/** The page gets a drawn star for every picture of `addPicture`. */
const showPictures = (page: Page) =>
	page.route(`${MEDIA}/uploads/**`, (route) =>
		route.fulfill({
			body: STAR,
			contentType: "image/svg+xml",
			headers: { "access-control-allow-origin": "*" },
		})
	);

/** The demo data has the items with files; players send one of each design. */
async function sendDesigns(browser: Browser): Promise<void> {
	const players: Session[] = [];
	for (const key of SENDERS) {
		giveGems(key);
		players.push(await enterAs(browser, key));
	}
	for (const [at, { design, kind }] of SAMPLE_DESIGNS.entries()) {
		const player = players[at % players.length] as Session;
		const picture =
			kind.needs === "picture"
				? { picture: addPicture(SENDERS[at % SENDERS.length] as string) }
				: {};
		const sound = isSoundKind(kind)
			? // Another note for each: the same file would be the same upload.
				{ uploadId: await uploadSound(player, kind, 300 + 20 * at) }
			: {};
		await write(player.api, "POST", "/api/workshop/submissions", {
			creator: true,
			description: "Made in the Item Designer.",
			designer: { ...design, ...picture, ...sound },
			itemName: `Sample ${kind.label}`,
			itemRarity: "Rare",
			tags: ["Item Designer"],
			title: titleOf(kind),
			type: "Item",
		});
	}
	await Promise.all(players.map(({ context }) => context.close()));
}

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

/** What waits for the staff: the designs and one balance change. */
const prepare = (browser: Browser) =>
	once("reviews", async () => {
		await sendDesigns(browser);
		const admin = await enter(browser, "admin");
		const reviewId = await proposeBalance(admin.api);
		await admin.context.close();
		return { reviewId };
	});

/** The card has its buttons, on every screen; the faults it has. */
async function lookAt(page: Page, title: string): Promise<string[]> {
	const card = cardOf(page, title);
	await card.scrollIntoViewIfNeeded(SLOW);
	const accept = press(card, "Accept");
	await expect.soft(accept, title).toBeVisible(SLOW);
	await expect.soft(press(card, "Decline"), title).toBeVisible();
	return (await accept.isVisible()) ? await misfits(page, title, accept) : [];
}

/** A moderator's walk has a picture of every kind, the others' of the first. */
async function seeItems(page: Page, role: StaffRole): Promise<string[]> {
	const faults: string[] = [];
	for (const [title, name] of DEMO_ITEMS) {
		await test.step(title, async () => {
			faults.push(...(await lookAt(page, title)));
			if (role === "mod" || name === "item") {
				await shoot(page, `2002-${role}-${name}`, cardOf(page, title));
			}
		});
	}
	for (const { kind } of SAMPLE_DESIGNS) {
		const title = titleOf(kind);
		await test.step(title, async () => {
			faults.push(...(await lookAt(page, title)));
			const card = cardOf(page, title);
			if (isSoundKind(kind)) {
				await expect.soft(press(card, "Play").first(), title).toBeVisible(SLOW);
			}
			if (kind.needs === "tag") {
				await expect.soft(card.getByText(TAG_WORDS).first()).toBeVisible(SLOW);
			}
			if (kind.needs === "picture") {
				const drawn = card.locator(`img[src^="${MEDIA}/uploads/"]`).first();
				await expect.soft(drawn, title).toBeVisible(SLOW);
			}
			if (role === "mod") {
				await shoot(page, `2002-mod-design-${kind.id}`, card);
			}
		});
	}
	return faults;
}

async function seeBalance(page: Page, role: StaffRole, reviewId: string) {
	const balance = page
		.getByRole("main")
		.first()
		.getByRole("listitem")
		.filter({ has: page.locator(`a[href$="${reviewId}"]`) });
	await balance.scrollIntoViewIfNeeded(SLOW);
	await expect(
		balance.getByText("damage", { exact: false }).first()
	).toBeVisible(SLOW);
	await shoot(page, `2002-${role}-balance`, balance);
}

async function seeCommunityVote(page: Page, role: StaffRole) {
	await page.goto(VOTES);
	const vote = cardOf(page, VOTE);
	await expect(vote).toBeVisible(SLOW);
	for (const option of OPTIONS) {
		await expect(vote.getByText(option).first()).toBeVisible();
	}
	const accept = press(vote, "Accept");
	await expect(accept).toBeVisible();
	const faults = await misfits(page, VOTE, accept);
	await shoot(page, `2002-${role}-community-vote`, vote);
	return faults;
}

for (const role of STAFF) {
	test(`${role} reviews: every item and vote in full in the list`, async ({
		browser,
	}) => {
		test.setTimeout(25 * MINUTES);
		const { reviewId } = await prepare(browser);
		const { page } = await enter(browser, role);
		await showPictures(page);
		await page.goto(ITEMS);
		const faults = await seeItems(page, role);
		await seeBalance(page, role, reviewId);
		faults.push(...(await seeCommunityVote(page, role)));
		expectNoFaults(faults);
	});
}

test("mod reviews: a vote on the card, and a saved filter hides nothing", async ({
	browser,
}) => {
	test.setTimeout(5 * MINUTES);
	const { context, page } = await enter(browser, "mod");
	const title = "The Tankbreaker (rocket launcher)";

	await test.step("the reason opens on the card", async () => {
		await page.goto(ITEMS);
		const card = cardOf(page, title);
		await card.scrollIntoViewIfNeeded(SLOW);
		await press(card, "Accept").click();
		await card.getByLabel("Reason").fill(REASON);
		await shoot(page, "2002-mod-vote-reason", card.getByLabel("Reason"));
		await press(card, "Send vote").click();
		await expect(card.getByText("You voted accept")).toBeVisible(SLOW);
		await expect(page).toHaveURL(ITEMS);
		await shoot(page, "2002-mod-vote-sent", card.getByText("You voted accept"));
	});

	await test.step("a filter that fits nothing is not kept", async () => {
		await page.goto(VOTES);
		const vote = cardOf(page, VOTE);
		await expect(vote).toBeVisible(SLOW);
		await page.getByRole("radio", { exact: true, name: "Bugs" }).click();
		const all = press(page.getByRole("main").first(), "Show all votes");
		await expect(all).toBeVisible(SLOW);
		await shoot(page, "2002-mod-filter-empty", all);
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
