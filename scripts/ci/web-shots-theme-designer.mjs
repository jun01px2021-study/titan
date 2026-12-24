// Test data of the theme designer (#1783, /theme) for the Web shots workflow,
// the sets "theme-designer", "theme-designer-five" and "theme-designer-ended"
// of web-shots-fixtures.mjs. "refetch" first: a made-up player with Titan+
// has two designs and wears the first, or five of them, or two after their
// Titan+ ended. In "site-own" and "site-own-mint" the first or the second one is
// worn on the whole website (#1947). A draft, a save and a delete change the made-up list, as the
// server would; nothing is sent to it.

/** The last id the API takes; no titan.tf player has it. */
export const STEAM_ID = "76561199999999999";
export const WHEN = "2026-12-24T12:00:00.000Z";

const NIGHT = {
	button: "#7cc7ff",
	card: "#1d2530",
	page: "#10161e",
	text: "#ecf2f8",
};
export const LOOKS = [
	{
		day: {
			button: "#7a3b1d",
			card: "#f6ece2",
			page: "#fcf7f2",
			text: "#2b1c12",
		},
		cards: {
			alpha: 45,
			blur: 14,
			border: 1,
			corners: 22,
			page: 55,
			shadow: 40,
			style: "glass",
		},
		layout: { place: "center", shape: "hexagon" },
		motion: "snow",
		moves: { button: "glow", card: "lift", entrance: "rise" },
		night: NIGHT,
		pieces: {},
		scene: { id: "xmas2023", kind: "ready" },
	},
	{
		day: {
			button: "#1d6a4a",
			card: "#e4f1ea",
			page: "#f4faf7",
			text: "#10241b",
		},
		fonts: {
			head: { id: "pacifico", size: 110, spacing: 0, weight: 400 },
			text: { id: "nunito", size: 105, spacing: 1, weight: 500 },
		},
		finish: {
			pattern: { amount: 20, color: "#ffffff", id: "dots", size: 100 },
		},
		motion: "none",
		night: { ...NIGHT, bar: "#ffb3d0", heading: "#a5f0cf", link: "#ffb3d0" },
		pieces: {},
		scene: {
			angle: 160,
			day: { from: "#d9f2e6", mid: ["#fbe3ee"], to: "#9fd3bb" },
			kind: "blend",
			night: { from: "#0c1f17", mid: ["#3a2140"], to: "#1f4a37" },
		},
	},
	{
		day: {
			button: "#a3341f",
			card: "#f7e9e6",
			page: "#fdf6f4",
			text: "#2a1310",
		},
		fonts: {
			head: { id: "black-ops-one", size: 125, spacing: 3, weight: 400 },
			text: { id: "oswald", size: 100, spacing: 1, weight: 400 },
		},
		cards: {
			alpha: 100,
			blur: 0,
			border: 2,
			corners: 6,
			page: 100,
			shadow: 50,
			style: "metal",
		},
		layout: { banner: "tall", shape: "shield" },
		effects: [
			{ amount: 60, direction: 170, id: "leaves", size: 110, speed: 100 },
			{ amount: 40, direction: 0, id: "embers", size: 100, speed: 100 },
		],
		motion: "none",
		night: NIGHT,
		pieces: {},
		scene: { id: "autumn", kind: "drawn" },
	},
];
export const NAMES = [
	"Smissmas",
	"Mint",
	"2Fort nights",
	"Mint 2",
	"Smissmas 2",
];

const design = (i) => ({
	draft: null,
	id: `test-design-${i + 1}`,
	look: LOOKS[i % LOOKS.length],
	name: NAMES[i],
	savedAt: WHEN,
	updatedAt: WHEN,
});

const DRAFT = /^\/api\/flair\/designs\/([\w-]+)\/draft$/;
const SAVE = /^\/api\/flair\/designs\/([\w-]+)\/save$/;
const WEAR = /^\/api\/flair\/designs\/([\w-]+)\/wear$/;
const ONE = /^\/api\/flair\/designs\/([\w-]+)$/;
const EQUIP = /^\/api\/flair\/equip$/;
const ALL = /^\/api\/flair\/designs$/;

/** The set for one signed-in test player. */
export const designer =
	(viewer, { count = 2, inventory, plus = true, site } = {}) =>
	() => {
		let designs = Array.from({ length: count }, (_, i) => design(i));
		// Where each design is worn: `site` is the number of the one on the website.
		let worn = site === undefined ? designs[0].id : null;
		let wornSite = site === undefined ? null : designs[site].id;
		const change = (id, fields) => {
			designs = designs.map((old) =>
				old.id === id ? { ...old, ...fields } : old
			);
			return designs.find((one) => one.id === id);
		};
		const equipped = () => {
			const copyOf = (wanted) => {
				const own = plus && designs.find(({ id }) => id === wanted);
				return own ? { id: own.id, look: own.look } : undefined;
			};
			const own = copyOf(worn);
			const siteOwn = copyOf(wornSite);
			return {
				...(own ? { own, theme: "theme-own" } : {}),
				...(siteOwn ? { siteOwn, siteTheme: "site-own" } : {}),
			};
		};
		return {
			reads: {
				...inventory?.().reads,
				"/api/core/viewer": () => ({
					...viewer,
					flair: equipped(),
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
				"/api/flair/designs": () => ({
					designs,
					limit: 5,
					plus,
					worn,
					wornSite,
				}),
				"/api/flair/mine": () => ({
					badgeYear: null,
					credits: viewer.balances.credits,
					equipped: equipped(),
					items: [],
					owned: ["theme-titan", "hat-party"],
					progress: {},
				}),
			},
			writes: [
				{
					answer: (_match, body) => {
						const made = {
							...design(0),
							draft: body.look,
							id: `test-design-new-${designs.length + 1}`,
							look: null,
							name: body.name,
							savedAt: null,
						};
						designs = [...designs, made];
						return made;
					},
					method: "POST",
					path: ALL,
					status: 201,
				},
				{
					answer: ([, id], body) =>
						change(id, { draft: body.look, name: body.name }),
					method: "PUT",
					path: DRAFT,
				},
				{
					answer: ([, id]) => change(id, { draft: null }),
					method: "DELETE",
					path: DRAFT,
				},
				{
					answer: ([, id], body) => ({
						design: change(id, {
							draft: null,
							look: body.look,
							name: body.name,
							savedAt: WHEN,
						}),
						dropped: [],
						fixes: { day: [], night: [] },
					}),
					method: "POST",
					path: SAVE,
				},
				{
					answer: ([, id], { places = ["profile"] }) => {
						worn = places.includes("profile") ? id : worn;
						wornSite = places.includes("site") ? id : wornSite;
						return { equipped: equipped() };
					},
					method: "POST",
					path: WEAR,
				},
				{
					// Only taking a design off: these players own no other theme.
					answer: (_match, { kind }) => {
						worn = kind === "theme" ? null : worn;
						wornSite = kind === "siteTheme" ? null : wornSite;
						return { equipped: equipped() };
					},
					method: "PUT",
					path: EQUIP,
				},
				{
					answer: ([, id]) => {
						designs = designs.filter((one) => one.id !== id);
						worn = worn === id ? null : worn;
						wornSite = wornSite === id ? null : wornSite;
						return { deleted: true };
					},
					method: "DELETE",
					path: ONE,
				},
			],
		};
	};
