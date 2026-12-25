// The trading card page says what crafting each set gives, and what the shop
// does with the items (#2038). The sets are made up in this browser: one to
// craft twice, one crafted before, and the largest, half collected.
import { cardCrate, crateSize } from "@hype/contracts/card-crate";
import { expect, test } from "@playwright/test";

import type { CardSeries } from "../../src/components/inventory/types";
import { DESKTOP, PHONE } from "../new-marks/kit";
import { SLOW } from "../social-proof/kit";
import { enter, shoot } from "./kit";

const ART = "https://titan.tf/art/cards";
const SERIES_3 = "dude eightsheer fk456 jun lecubon leeroy poot-man";
const SERIES_5 =
	"dude dust eightsheer fk456 jun lecubon leeroy main_base mann_city orange_plaza orange_transport orange_x7 poot-man the_trial the_waves";
const SERIES_4 =
	"ammo-crate bleachers camo-ex celebrations connection-termination control-room copy-cat creators-kerfuffle daylightyx ex-aftermath ex-row ex-row-ii ex-row-iii ex-traordinaires ex-trio excitement-scrapped faith-and-hibiki-ex faith-ex fireplace fk-ex gravel-pit-night green green-ex grim-ex halloween headquarters-cafeteria hellish-titans hibiki hibiki-ex in-the-park in-the-park-cast jun-ex-reboot lecubon-ex lecubon-itp-ex leeroy-ex meet-the-team movie-night myst-ex myst-ex-citement myst-ex-gets-personal myst-ex-ii myst-ex-iii myst-ex-off-duty no-context normal-leeroy normal-myst noticeboard poot-man-ex poot-man-ex-ii red-coat sandwich sarah snowy-owl story-time the-crown the-freaks the-line-up the-long-table the-start titan-hq triple-trouble vs-titan winter-trio";

const ONCE = "Only items from the first crate can be sold to the shop.";
const NEVER = "Items from this crate can't be sold to the shop.";

type SetCard = CardSeries["cards"][number];

/** A set of these cards; `countOf` says how many of each the player has. */
function cardSet(
	id: number,
	title: string,
	slugs: string,
	quality: SetCard["quality"],
	{ countOf, crafted }: { countOf: (at: number) => number; crafted: number }
): CardSeries {
	const cards = slugs.split(" ").map((slug, at) => ({
		base: null,
		count: countOf(at),
		description: "",
		designer: null,
		fullImage: `${ART}/series${id}/${slug}_full.jpg`,
		function: "",
		image: `${ART}/series${id}/${slug}.png`,
		itemId: `test-card-${id}-${slug}`,
		legacyId: null,
		levelRange: null,
		limited: false,
		name: `Trading Card Series ${id}: ${slug.replaceAll(/[-_]/gu, " ")}`,
		price: 0,
		quality,
		sale: 0,
		type: "Trading Card",
	}));
	const owned = cards.filter(({ count }) => count > 0).length;
	return {
		cards,
		craftable: owned === cards.length,
		crafted,
		id,
		owned,
		title: `Series ${id}: ${title}`,
		total: cards.length,
	} as CardSeries;
}

const SETS = [
	{
		note: ONCE,
		set: cardSet(3, "The Legends", SERIES_3, "Legendary", {
			countOf: () => 2,
			crafted: 0,
		}),
		shot: "never-crafted",
	},
	{
		note: NEVER,
		set: cardSet(5, "Return of the Legends", SERIES_5, "Mythic", {
			countOf: () => 1,
			crafted: 2,
		}),
		shot: "crafted-before",
	},
	{
		note: undefined,
		set: cardSet(4, "Titan EX", SERIES_4, "Rare", {
			countOf: (at) => (at < 27 ? 1 : 0),
			crafted: 0,
		}),
		shot: "largest",
	},
];

test("each card set says its reward and the shop rule (#2038)", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const { context, page } = await enter(browser, "user2");
	await page.route("**/api/inventory/cards", (route) =>
		route.fulfill({ json: { series: SETS.map(({ set }) => set) } })
	);
	await page.goto("/inventory/cards");
	for (const { note, set, shot } of SETS) {
		const box = page.locator("[data-slot=card]").filter({ hasText: set.title });
		const reward = box.getByText(
			`a Supply Crate with ${crateSize(set.total)} random items`
		);
		await expect(reward).toBeVisible(SLOW);
		for (const { rarity, rewards } of cardCrate(set.total)) {
			await expect(
				box.getByText(`${rewards} ${rarity}`, { exact: true })
			).toBeVisible();
		}
		await expect(box.getByText(ONCE)).toHaveCount(note === ONCE ? 1 : 0);
		await expect(box.getByText(NEVER)).toHaveCount(note === NEVER ? 1 : 0);
		await shoot(page, `2038-${shot}`, reward);
	}
	// Nothing is wider than the screen.
	for (const size of [PHONE, DESKTOP]) {
		await page.setViewportSize(size);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth
			)
		).toBeLessThanOrEqual(0);
	}
	await context.close();
});
