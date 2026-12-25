// Test data of the trading card page (#2038) for the Web shots workflow, the
// set "cards" of web-shots-fixtures.mjs, on /inventory/cards: a made-up player
// has Series 3 twice and never crafted it, crafted Series 5 before and has it
// again, and holds some cards of the largest set. Nothing is ever crafted.

const SPACE = /\s+/;
const BREAK = /[-_]/;
const slugs = (text) => text.trim().split(SPACE);
const SERIES_3 = slugs(`
	dude eightsheer fk456 jun lecubon leeroy poot-man
`);
const SERIES_4 = slugs(`
	ammo-crate bleachers camo-ex celebrations connection-termination
	control-room copy-cat creators-kerfuffle daylightyx ex-aftermath ex-row
	ex-row-ii ex-row-iii ex-traordinaires ex-trio excitement-scrapped
	faith-and-hibiki-ex faith-ex fireplace fk-ex gravel-pit-night green
	green-ex grim-ex halloween headquarters-cafeteria hellish-titans hibiki
	hibiki-ex in-the-park in-the-park-cast jun-ex-reboot lecubon-ex
	lecubon-itp-ex leeroy-ex meet-the-team movie-night myst-ex
	myst-ex-citement myst-ex-gets-personal myst-ex-ii myst-ex-iii
	myst-ex-off-duty no-context normal-leeroy normal-myst noticeboard
	poot-man-ex poot-man-ex-ii red-coat sandwich sarah snowy-owl story-time
	the-crown the-freaks the-line-up the-long-table the-start titan-hq
	triple-trouble vs-titan winter-trio
`);
const SERIES_5 = slugs(`
	dude dust eightsheer fk456 jun lecubon leeroy main_base mann_city
	orange_plaza orange_transport orange_x7 poot-man the_trial the_waves
`);

const card = (series, quality, slug, count) => {
	const image = `https://titan.tf/art/cards/series${series}/${slug}`;
	const words = slug.split(BREAK).map((w) => w[0].toUpperCase() + w.slice(1));
	return {
		base: null,
		count,
		description: "",
		designer: null,
		fullImage: `${image}_full.jpg`,
		function: "",
		image: `${image}.png`,
		itemId: `test-card-${series}-${slug}`,
		legacyId: null,
		levelRange: null,
		limited: false,
		name: `Trading Card Series ${series}: ${words.join(" ")}`,
		price: 0,
		quality,
		sale: 0,
		type: "Trading Card",
	};
};

const cardSet = (id, title, crafted, cards) => {
	const owned = cards.filter(({ count }) => count > 0).length;
	return {
		cards,
		craftable: owned === cards.length,
		crafted,
		id,
		owned,
		title,
		total: cards.length,
	};
};

const SETS = [
	cardSet(
		3,
		"Series 3: The Legends",
		0,
		SERIES_3.map((slug) => card(3, "Legendary", slug, 2))
	),
	cardSet(
		5,
		"Series 5: Return of the Legends",
		2,
		SERIES_5.map((slug) => card(5, "Mythic", slug, 1))
	),
	cardSet(
		4,
		"Series 4: Titan EX",
		0,
		SERIES_4.map((slug, index) => card(4, "Rare", slug, index < 27 ? 1 : 0))
	),
];

/** The set for one signed-in test player. */
export const tradingCards = (viewer) => () => ({
	reads: {
		"/api/core/viewer": () => viewer,
		"/api/inventory/cards": () => ({ series: SETS }),
	},
	writes: [],
});
