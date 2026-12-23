// A made-up signed-in player for the pictures of the released launcher
// (launcher-shots.mjs player): the runner has no account, so the window's own
// questions about the account, the chat and the streaks get test answers. All
// the rest (the page, the styles, the pictures) is the released launcher's.

/** The last ids the API takes; no titan.tf player has them. */
const ME = "76561199999999999";
const OTHER = "76561199999999998";
const LEVEL = 42;
const STREAK_DAYS = 12;
const PORTRAIT =
	"https://titan.tf/api/core/avatar/class/heavy/australium-gold.png";

/** `worn` wears the Santa Hat on a streak, `portrait` chose a class portrait. */
const LOOKS = {
	portrait: { days: 0, flair: null, image: PORTRAIT },
	worn: {
		days: STREAK_DAYS,
		flair: {
			backdrop: "backdrop-dusk",
			frame: "frame-laurel",
			hat: "hat-santa-2026",
		},
		image: "",
	},
};
export const LOOK_NAMES = Object.keys(LOOKS);

const line = (index, author, message) => ({
	author,
	channel: "global",
	createdAt: new Date(Date.now() - (4 - index) * 120_000).toISOString(),
	id: `6ade8b36${String(index).padStart(16, "0")}`,
	map: "",
	message,
	mine: author.steamId === ME,
	serverName: "",
	web: true,
});

/** What the window hears for each command; `site_api` goes by its path. */
export function answersOf(look) {
	const { days, flair, image } = LOOKS[look];
	const person = (name, steamId, extra) => ({
		avatar: "",
		badge: null,
		level: LEVEL,
		levelBucket: 4,
		name,
		nameColor: "",
		steamId,
		userId: `test-${steamId.slice(-2)}`,
		...extra,
	});
	const me = person("Test player", ME, { avatar: image, flair });
	const other = person("Second test player", OTHER, {});
	const items = [
		line(1, other, "Test line one"),
		line(2, me, "Test line two"),
		line(3, other, "Test line three"),
	];
	const cursor = {
		after: items.at(-1).id,
		before: items[0].id,
		eventsAfter: new Date().toISOString(),
		live: null,
	};
	const global = { id: "global", map: "", name: "Global" };
	return {
		commands: {
			chat_channels: {
				channels: [
					{
						...global,
						connecting: 0,
						countryId: "",
						flagId: "",
						joinable: true,
						kind: "global",
						last: null,
						online: true,
						players: 2,
						slots: 38,
					},
				],
				emotes: {},
				global: { players: 2, slots: 38 },
			},
			chat_emotes: { items: [], quota: null },
			chat_messages: {
				cursor,
				emotes: {},
				events: [],
				hasMore: false,
				items: [],
			},
			chat_open: {
				channel: global,
				cursor,
				emotes: {},
				hasMore: false,
				items,
				players: [other, me],
			},
			get_account: {
				age: { bracket: "18plus" },
				balances: { credits: 125_050, gems: 340 },
				ban: null,
				flair,
				level: LEVEL,
				levelProgress: 0.64,
				playing: null,
				plus: false,
				timezone: null,
				twoStep: null,
				unreadNotifications: 0,
				user: {
					id: me.userId,
					image: image || null,
					name: me.name,
					role: "user",
					steamId: ME,
				},
			},
			get_notifications: [],
			list_sessions: { items: [], recommendedMax: 5 },
		},
		site: {
			"/api/social/levels": { levels: { [ME]: { flair, level: LEVEL } } },
			"/api/social/streaks": { streaks: days ? { [ME]: days } : {} },
		},
	};
}

/**
 * Runs in the window before its own scripts. Commands travel as `fetch` calls
 * to ipc.localhost; the ones above are answered here, the rest go to Rust.
 */
export function answerInWindow({ commands, site }) {
	const real = window.fetch.bind(window);
	const reply = (body) =>
		new Response(JSON.stringify(body), {
			headers: { "content-type": "application/json", "Tauri-Response": "ok" },
		});
	window.fetch = (input, init) => {
		const url = new URL(input?.url ?? input, location.href);
		if (url.hostname !== "ipc.localhost") {
			return real(input, init);
		}
		const command = url.pathname.slice(1);
		if (command in commands) {
			return Promise.resolve(reply(commands[command]));
		}
		if (command === "site_api") {
			const { path } = JSON.parse(init.body);
			const known = site[path.split("?")[0]];
			if (known) {
				return Promise.resolve(
					reply({
						body: JSON.stringify(known),
						contentType: "application/json",
						requestId: null,
						retryAfter: null,
						status: 200,
					})
				);
			}
		}
		return real(input, init);
	};
}
