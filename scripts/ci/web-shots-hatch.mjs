// Test data of hatching pet eggs (#1997) for the Web shots workflow, the sets
// "hatch-one" (a Legendary pet), "hatch-many" (24 eggs) and "hatch-kinds" (24
// eggs of all six rarities, of which a Mythic one hatches, #2001) of
// web-shots-fixtures.mjs. The player, the pets and their numbers are made up;
// the pictures are the site's own. "refetch" first on
// /inventory/me?category=Pet%20Egg, then "See odds and hatch", "Hatch". For
// the batch "All 24" goes before it: the job runs a few seconds and the toast
// of bulk jobs offers "See result", on any page. The odds are the live ones.

const HATCH = /^\/api\/pets\/hatch\/jobs$/;
const SEEN = /^\/api\/bulk-jobs\/test-hatch\/seen$/;
const JOB_ID = "test-hatch";
const EGGS = 24;
const BATCH_MS = 6000;
const AT = "2026-12-25T12:00:00.000Z";
const PLAIN_ITEM = {
	description: "",
	function: "",
	legacyId: null,
	levelRange: null,
	limited: false,
	price: 0,
	sale: 0,
};
const EGG_ITEM = {
	...PLAIN_ITEM,
	description:
		"Hatches into one random pet. The species, the rarity and the looks are down to luck, and you see the odds before you hatch it.",
	image: "art/items/pet-egg.webp",
	itemId: "test-item-egg",
	name: "Pet Egg",
	quality: "Rare",
	type: "Pet Egg",
};

const kindOf = (quality) => ({
	...EGG_ITEM,
	description: `Found while playing. Hatches into one random pet from the pool of ${quality} Pet Eggs, and you see the pool and the odds before you hatch it.`,
	function: `PetEgg_${quality.toLowerCase()}`,
	image: `art/items/pet-egg-${quality.toLowerCase()}.webp`,
	itemId: `test-item-egg-${quality.toLowerCase()}`,
	name: `${quality} Pet Egg`,
	quality,
});
/** The eggs found while playing, the first is the one that hatches. */
export const EGG_KINDS = [
	"Mythic",
	"Legendary",
	"Epic",
	"Rare",
	"Uncommon",
	"Common",
].map(kindOf);

/** Rarest first: rarity, number in pets.cfg, name, picture, tint, size. */
const PETS = [
	["Legendary", 42, "Balloonicorn", "balloonicorn", "9775FA", 118],
	["Epic", 7, "Baby Seal (Turtle)", "baby-seal-turtle", "63E6BE", 104],
	["Epic", 55, "Yeti", "yeti", "74C0FC", 121],
	["Rare", 16, "Hugcrab", "hugcrab", "FF6B6B", 92],
	["Rare", 77, "Frog", "frog", "", 100],
	["Rare", 38, "Bonus Duck", "bonus-duck", "FFE066", 110],
	["Uncommon", 21, "Doggy Dog", "doggy-dog", "", 97],
	["Uncommon", 45, "Crocodile", "crocodile", "8CE99A", 88],
	["Uncommon", 1, "Seal", "seal", "", 115],
	["Uncommon", 84, "Spycrab", "spycrab", "", 100],
	["Uncommon", 103, "Cow", "cow", "F783AC", 94],
	["Uncommon", 66, "Watermelon", "watermelon", "", 107],
	["Common", 18, "Crow", "crow", "", 90],
	["Common", 19, "Seagull", "seagull", "", 101],
	["Common", 20, "Pigeon", "pigeon", "808890", 84],
	["Common", 86, "Cactus", "cactus", "", 100],
	["Common", 81, "Cake", "cake", "", 112],
	["Common", 80, "Pumpkin", "pumpkin", "", 96],
	["Common", 118, "Skeleton", "skeleton", "F1F3F5", 100],
	["Common", 5, "Baby Seal", "baby-seal", "", 82],
	["Common", 68, "Palm Tree", "palm-tree", "", 120],
	["Common", 73, "Dispenser", "dispenser", "", 100],
	["Common", 26, "Antlion", "antlion", "", 109],
	["Common", 78, "Payload Bomb", "payload-bomb", "", 87],
];
/** What a pet of level 1 has, in tenths of a percent. */
const PERKS = {
	Common: [11],
	Epic: [19, 13],
	Legendary: [26, 17],
	Rare: [24],
	Uncommon: [16],
};
const PERK_KEYS = ["xp", "credits", "contracts", "luck", "present", "cash"];
const MOODS = ["playful", "calm", "curious", "brave", "shy", "lazy"];

const itemOf = ([quality, species, name, picture]) => ({
	...PLAIN_ITEM,
	description: "A pet that follows you in game.",
	image: `art/pets/items/${picture}.webp`,
	itemId: `test-pet-item-${species}`,
	name,
	quality,
	type: "Pet",
});
const looksOf = ([rarity, species, speciesName, , colour, size], index) => ({
	colour,
	effect: "",
	generation: 1,
	hunger: "fed",
	level: 1,
	mood: MOODS[index % MOODS.length],
	name: "",
	parents: [],
	perks: PERKS[rarity].map((tenths, place) => ({
		key: PERK_KEYS[(index + place) % PERK_KEYS.length],
		tenths,
	})),
	rarity,
	size,
	skin: 0,
	species,
	speciesName,
	title: "",
});
const idOf = (index) => `test-pet-${index}`;

/** The pet as a row of the job's result. */
const dropOf = (row, index, eggImage) => ({
	bonus: false,
	copyId: idOf(index),
	count: 1,
	eggImage,
	item: itemOf(row),
	key: idOf(index),
	level: null,
	pet: looksOf(row, index),
	unusual: null,
});

/** The pet as /api/pets lists it. */
const ownPet = (row, index) => {
	const looks = looksOf(row, index);
	return {
		...looks,
		born: AT,
		earnedTitles: [],
		equipped: false,
		favourite: false,
		favouriteFood: "banana",
		food: 100,
		id: idOf(index),
		item: itemOf(row),
		nextLevelXp: 60,
		perksNow: looks.perks,
		serial: 910_000 + index,
		title: null,
		unusual: null,
		xp: 0,
	};
};

/** The pet as an inventory row, for its own window. */
const petRow = (row, index) => ({
	...itemOf(row),
	count: 1,
	favourite: false,
	id: idOf(index),
	level: null,
	pet: looksOf(row, index),
	serial: 910_000 + index,
});
const eggRow = (item, index) => ({
	...item,
	count: 1,
	favourite: false,
	id: `test-egg-${index}`,
	level: null,
	serial: null,
});

const jobOf = (count, done, seen, eggImage) => ({
	best: done > 0 ? dropOf(PETS[0], 0, eggImage) : null,
	createdAt: AT,
	done,
	failed: [],
	finishedAt: done === count ? "2026-12-25T12:00:06.000Z" : null,
	id: JOB_ID,
	kind: "eggs",
	label: null,
	play: null,
	reel: count === 1,
	retrying: false,
	seen,
	status: done === count ? "done" : "running",
	stopping: false,
	total: count,
});

/** A player with 24 eggs of these kinds, of which `count` of the first hatch. */
export const hatching =
	(viewer, inventory, count = 1, kinds = [EGG_ITEM]) =>
	() => {
		let started = 0;
		let seen = false;
		const pets = PETS.slice(0, count);
		const eggs = kinds.map(eggRow);
		const { image } = kinds[0];
		const items = inventory([...eggs, ...pets.map(petRow)]).reads;
		/** A batch takes a few seconds; one egg is there at once. */
		const done = () => {
			if (started === 0) {
				return 0;
			}
			const part = count === 1 ? 1 : (Date.now() - started) / BATCH_MS;
			return Math.min(count, Math.floor(part * count));
		};
		const job = () => jobOf(count, done(), seen, image);
		return {
			reads: {
				...items,
				"/api/bulk-jobs": () => ({
					jobs: started > 0 && !seen ? [job()] : [],
				}),
				[`/api/bulk-jobs/${JOB_ID}`]: () => ({ detail: null, job: job() }),
				[`/api/bulk-jobs/${JOB_ID}/drops`]: () => ({
					items: pets.map((row, index) => dropOf(row, index, image)),
					limit: 60,
					page: 1,
					pages: 1,
					total: count,
				}),
				"/api/core/viewer": () => viewer,
				"/api/pets": () => {
					const hatched = pets.slice(0, done()).map(ownPet);
					const each = EGGS / kinds.length;
					return {
						eggs: eggs
							.map(({ id }, index) => ({
								count: index === 0 ? each - hatched.length : each,
								id,
								item: kinds[index],
							}))
							.filter((egg) => egg.count > 0),
						foods: [],
						page: 1,
						pages: 1,
						pets: hatched,
						total: hatched.length,
						worn: null,
					};
				},
			},
			writes: [
				{
					answer: () => {
						started = Date.now();
						return {
							job: job(),
							results:
								count === 1
									? [
											{
												eggId: eggs[0].id,
												eggImage: image,
												pet: ownPet(PETS[0], 0),
											},
										]
									: null,
							started: true,
						};
					},
					method: "POST",
					path: HATCH,
				},
				{
					answer: () => {
						seen = true;
						return job();
					},
					method: "POST",
					path: SEEN,
				},
			],
		};
	};
