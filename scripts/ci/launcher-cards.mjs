// Opens the player card (#1834) in the released launcher for
// `launcher-shots.mjs cards`: from players in its Feed, and from a chat line
// of a player who has the Team, Contributor and Donor badges. The card and the
// pictures on it are the live ones; only the chat lines are made up.
import {
	answerInWindow,
	answersOf,
	LOOK_NAMES,
	OTHER,
} from "./launcher-player.mjs";

const CARD = '[data-slot="hover-card-content"]';
const PLAYER = 'a[data-slot="hover-card-trigger"]';
const BOARD = "https://titan.tf/leaderboards/career";
const PROFILE = "https://titan.tf/api/social/profiles";
const BADGES = ["adminBadge", "contributor", "donor"];
const FEED_CARDS = 12;
const WAIT_MS = 20_000;
const HOVERS = 4;
const HOVER_MS = 6000;
/** The level bar, the featured stats and the frame come after the card. */
const DRAWN_MS = 4000;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** A player from the leaderboards who has every badge. */
async function playerWithBadges() {
	const page = await (await fetch(BOARD)).text();
	const ids = new Set(
		[...page.matchAll(/\/u\/(\d{17})/gu)].map(([, id]) => id)
	);
	for (const id of ids) {
		const profile = await (await fetch(`${PROFILE}/${id}`)).json();
		if (BADGES.every((badge) => profile[badge])) {
			return id;
		}
	}
	throw new Error("no player on the leaderboards has every badge");
}

/** The card's badges, each with whether its picture loads in this window. */
const badgesOf = (card) =>
	card.evaluate((element) =>
		Promise.all(
			[...element.querySelectorAll("svg[data-badge]")].map(async (badge) => {
				const image = new Image();
				image.src = badge.querySelector("image").getAttribute("href");
				await image.decode().catch(() => null);
				return {
					key: badge.dataset.badge,
					loads: image.naturalWidth > 0,
					src: image.src,
				};
			})
		)
	);

/** Hovers a player, reads the card's badges and takes the picture. */
async function openCard(page, player, take) {
	const card = page.locator(CARD);
	const open = card.getByText("View profile");
	// A picture that loads above the player moves the player from the pointer.
	for (let left = HOVERS; left > 0 && !(await open.isVisible()); left -= 1) {
		await page.mouse.move(1, 1);
		await player.scrollIntoViewIfNeeded();
		await player.hover();
		await open.waitFor({ timeout: HOVER_MS }).catch(() => null);
	}
	if (!(await open.isVisible())) {
		const shown = (await card.count()) ? await card.innerText() : "nothing";
		throw new Error(`the card did not open, it shows: ${shown}`);
	}
	await sleep(DRAWN_MS);
	const badges = await badgesOf(card);
	await take();
	await page.mouse.move(1, 1);
	await card.waitFor({ state: "hidden", timeout: WAIT_MS });
	const broken = badges.filter(({ loads }) => !loads);
	if (broken.length > 0) {
		throw new Error(`broken badges: ${JSON.stringify(broken)}`);
	}
	return badges.map(({ key }) => key);
}

/** One card for each player on the open Feed page. */
async function feedCards(page, take) {
	const players = page.getByRole("main").locator(PLAYER);
	await players.first().waitFor({ timeout: WAIT_MS });
	const links = await players.evaluateAll((all) => [
		...new Set(all.map((link) => link.getAttribute("href"))),
	]);
	const seen = [];
	for (const [index, href] of links.slice(0, FEED_CARDS).entries()) {
		const player = players.and(page.locator(`[href="${href}"]`)).first();
		seen.push(await openCard(page, player, () => take(`feed-${index + 1}`)));
	}
	console.log(`::notice::Feed: ${seen.length} cards, badges ${seen.flat()}`);
}

/** The card of the player in the open chat who has every badge. */
async function chatCard(page, steamId, take) {
	const player = page
		.getByRole("main")
		.locator(`${PLAYER}[href*="${steamId}"]`)
		.first();
	const badges = await openCard(page, player, () => take("chat"));
	if (badges.length < BADGES.length) {
		throw new Error(`the card in the chat has only ${badges}`);
	}
	console.log(`::notice::Chat: the card shows ${badges}`);
}

/** The card from the Feed, signed out, and then from a chat line. */
export async function cards(page, { show, startChat, take }) {
	const steamId = await playerWithBadges();
	const as = (theme) => (place) => take(`card-${place}-${theme}`);
	for (const theme of ["dark", "light"]) {
		await show(theme, "feed");
		await feedCards(page, as(theme));
	}
	const test = JSON.stringify(answersOf(LOOK_NAMES[0]));
	const answers = JSON.parse(test.replaceAll(OTHER, steamId));
	await page.addInitScript(answerInWindow, answers);
	for (const theme of ["dark", "light"]) {
		await show(theme, "chat");
		await startChat();
		await chatCard(page, steamId, as(theme));
	}
}
