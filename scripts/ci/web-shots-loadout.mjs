// Test data of the TF2 items on /loadout for the Web shots workflow, the set
// "loadout" of web-shots-fixtures.mjs: a made-up player whose Soldier wears a
// Strange Rocket Launcher with Strange Parts and all there is to pick, and a
// painted hat with spells that the Scout wears too. "refetch" first. Saves are
// answered here and never reach titan.tf.

const LOADOUTS = "/api/tf2/creations/loadouts";
const PRESETS = [0, 1, 2, 3, 4, 5, 6, 7];

/** The B.M.O.C., a hat every class can have. */
const HAT = {
	defindex: 666,
	paint: 0x7d_40_71,
	quality: "unusual",
	slot: "cosmetic",
	spells: ["spectral-spectrum", "team-spirit-footprints"],
	unusual: 13,
};
const LAUNCHER = {
	defindex: 18,
	killstreak: 3,
	killstreaker: 2002,
	parts: [39, 21],
	quality: "strange",
	sheen: 1,
	slot: "primary",
};

const payload = (cls, items) => ({
	class: cls,
	held: "primary",
	items,
	schemaVersion: 1,
});
const START = [
	payload("soldier", [LAUNCHER, HAT]),
	payload("scout", [{ defindex: 13, slot: "primary" }, HAT]),
];

const PRESET = /^\/api\/tf2\/creations\/loadouts\/active\/presets\/(\d)$/;
const CHANGES = /^\/api\/tf2\/creations\/loadouts\/active\/presets$/;

/** The set for one signed-in test player. */
export const loadout = (viewer) => () => {
	const worn = new Map([[0, new Map(START.map((p) => [p.class, p]))]]);
	const wear = (preset, items) => {
		const classes = worn.get(preset) ?? new Map();
		worn.set(preset, classes.set(items.class, items));
	};
	const loadouts = (preset) =>
		[...(worn.get(preset)?.values() ?? [])].map((items, at) => ({
			class: items.class,
			name: "TEST DATA",
			payload: items,
			slug: `testdata${preset}${at}`,
		}));
	const viewOf = (preset) => ({ enabled: true, loadouts: loadouts(preset) });
	return {
		reads: {
			"/api/core/viewer": () => viewer,
			"/api/inventory/loadout": () => ({
				activePreset: 0,
				presets: PRESETS.map((preset) => ({ preset, slots: [] })),
			}),
			"/api/inventory/loadout/weapons": () => ({ copies: [], presets: [] }),
			[`${LOADOUTS}/active`]: () => ({ active: [], enabled: true }),
			[`${LOADOUTS}/active/counts`]: () => ({
				weapons: [
					{
						defindex: LAUNCHER.defindex,
						kills: 1234,
						parts: [
							{ count: 5678, type: 39 },
							{ count: 12, type: 21 },
						],
					},
				],
			}),
			...Object.fromEntries(
				PRESETS.map((preset) => [
					`${LOADOUTS}/active/presets/${preset}`,
					() => viewOf(preset),
				])
			),
		},
		writes: [
			{
				answer: ([, preset], items) => {
					wear(Number(preset), items);
					return viewOf(Number(preset));
				},
				method: "PUT",
				path: PRESET,
			},
			{
				answer: (_match, { changes }) => {
					for (const change of changes) {
						wear(change.preset, change.payload);
					}
					const changed = new Set(changes.map(({ preset }) => preset));
					return {
						enabled: true,
						presets: [...changed].map((preset) => ({
							loadouts: loadouts(preset),
							preset,
						})),
					};
				},
				method: "PUT",
				path: CHANGES,
			},
		],
	};
};
