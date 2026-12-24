// Test data of the nameplates, avatar frames and name styles a player designs
// (#1630, the Item Designer) for the Web shots workflow, the sets
// "look-designer", "look-designer-five" and "look-designer-ended" of
// web-shots-fixtures.mjs. "refetch" first: a made-up player with Titan+ has
// three designs, one of each kind, and wears them all, or has five of them, or
// three after their Titan+ ended. A save, a delete and a design put on change
// the made-up list, as the server would; nothing is sent to it.
import { STEAM_ID, WHEN } from "./web-shots-theme-designer.mjs";

/** A saved design is its own id (packages/contracts/src/flair-piece.ts). */
const PIECES = [
	[
		"nameplate",
		"Harbour",
		"plate-own:1.1b2a4a_2f5f8a_7cc7ff.90.waves.solid_ffd36a_2.snow.none",
	],
	["frame", "Champion", "frame-own:1.laurel.ffd36a_ff7a3d.6.2.turn.none"],
	[
		"nameStyle",
		"Ember",
		"name-own:1.pacifico.400.0.7a3b1d_a3341f.ffc46b_ff8a5c.none.1.sweep",
	],
	[
		"nameplate",
		"Sunrise",
		"plate-own:1.ffb347_ff5e62.100.stripes.none.embers_60_0_120_100.none",
	],
	["frame", "Lagoon", "frame-own:1.ring.4fe3d0_3a7bd5.5.1.none.none"],
];
const KIND_OF = {
	"frame-own": "frame",
	"name-own": "nameStyle",
	"plate-own": "nameplate",
};

const design = ([kind, name, piece], i) => ({
	createdAt: WHEN,
	id: `test-piece-${i + 1}`,
	kind,
	name,
	piece,
	updatedAt: WHEN,
});

const WEAR = /^\/api\/flair\/pieces\/([\w-]+)\/wear$/;
const ONE = /^\/api\/flair\/pieces\/([\w-]+)$/;
const ALL = /^\/api\/flair\/pieces$/;
const EQUIP = /^\/api\/flair\/equip$/;

/** The set for one signed-in test player. */
export const lookDesigner =
	(viewer, { count = 3, plus = true } = {}) =>
	() => {
		let pieces = PIECES.slice(0, count).map(design);
		/** The id of the look in each slot. */
		let slots = Object.fromEntries(
			pieces.slice(0, 3).map(({ kind, piece }) => [kind, piece])
		);
		const equipped = () => (plus ? slots : {});
		const wear = (kind, piece) => {
			const { [kind]: _before, ...rest } = slots;
			slots = piece ? { ...rest, [kind]: piece } : rest;
			return { equipped: equipped() };
		};
		const find = (id) => pieces.find((one) => one.id === id);
		return {
			reads: {
				"/api/core/viewer": () => ({
					...viewer,
					plus,
					profile: {
						activityStreak: 0,
						avatar: "",
						createdAt: null,
						daily: {},
						id: "test-profile",
						legacyId: null,
						name: viewer.user.name,
						nameColor: "",
						plusUntil: null,
						score: 0,
						steamId: STEAM_ID,
						username: null,
					},
					user: { ...viewer.user, steamId: STEAM_ID },
				}),
				"/api/flair/mine": () => ({
					badgeYear: null,
					credits: viewer.balances.credits,
					equipped: equipped(),
					items: [],
					owned: ["hat-party"],
					progress: {},
				}),
				"/api/flair/pieces": () => ({
					limit: 5,
					pieces,
					plus,
					worn: pieces
						.filter(({ kind, piece }) => slots[kind] === piece)
						.map(({ id }) => id),
				}),
			},
			writes: [
				{
					answer: (_match, { name, piece }) => {
						const kind = KIND_OF[piece.split(":")[0]];
						const made = design([kind, name, piece], pieces.length + 10);
						pieces = [...pieces, made];
						return { fixed: false, piece: made };
					},
					method: "POST",
					path: ALL,
					status: 201,
				},
				{
					answer: ([, id], { name, piece }) => {
						const old = find(id);
						if (slots[old.kind] === old.piece) {
							wear(old.kind, piece);
						}
						pieces = pieces.map((one) =>
							one.id === id ? { ...one, name, piece } : one
						);
						return { fixed: false, piece: find(id) };
					},
					method: "PUT",
					path: ONE,
				},
				{
					answer: ([, id]) => {
						const { kind, piece } = find(id);
						return wear(kind, piece);
					},
					method: "POST",
					path: WEAR,
				},
				{
					answer: (_match, { itemId, kind }) => wear(kind, itemId),
					method: "PUT",
					path: EQUIP,
				},
				{
					answer: ([, id]) => {
						const { kind, piece } = find(id);
						pieces = pieces.filter((one) => one.id !== id);
						if (slots[kind] === piece) {
							wear(kind, null);
						}
						return { deleted: true };
					},
					method: "DELETE",
					path: ONE,
				},
			],
		};
	};
