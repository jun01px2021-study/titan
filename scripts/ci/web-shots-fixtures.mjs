// Test data for the Web shots workflow (`SHOT_FIXTURES`, web-shots.mjs). The
// page is the live site's; only the answers below are replaced, and only
// inside the CI browser. The player is made up: no real name, account id,
// session or inventory. Each set is a function, so every size and theme
// starts fresh. `reads` answers a GET path, given titan.tf's own signed-out
// answer; `writes` answers a write. Any other write is blocked by the script.

const TF2_ICONS = "/assets/tf/icons/backpack";

/** Items by look: two TF2 models in non-gold qualities, one titan card. */
const ITEMS = {
	card: {
		image: "/art/items/golden-key.webp",
		name: "Golden Key",
		quality: "Rare",
	},
	strange: {
		image: `${TF2_ICONS}/weapons/c_models/c_pickaxe/c_pickaxe.webp`,
		name: "The Escape Plan",
		quality: "Strange",
	},
	unusual: {
		image: `${TF2_ICONS}/player/items/soldier/soldier_hat.webp`,
		name: "Soldier's Stash",
		quality: "Unusual",
	},
};

const adventItem = (look) => ({
	...ITEMS[look],
	chest: false,
	description: "",
	itemId: `test-item-${look}`,
	kind: "item",
	quantity: 1,
});

const PAST_DOOR = [{ amount: 50_000, kind: "credits" }];
const OPEN_DOOR = /^\/api\/advent\/doors\/(\d+)\/open$/;

/** The live calendar with a test player who opened every door before today's. */
function advent(reward, startsOpen = false) {
	return () => {
		let open = startsOpen;
		let shown = null;
		const read = (live) => {
			const { calendar } = live;
			if (!calendar) {
				return live;
			}
			const today = calendar.today ?? calendar.doors.length;
			const doors = calendar.doors.map((door) => {
				const past = door.day < today;
				if (door.day > today) {
					return door;
				}
				return {
					...door,
					openedAt: past || open ? `${door.date}T12:00:00.000Z` : null,
					reward: past ? PAST_DOOR : (open && reward) || null,
					state: past || open ? "opened" : "ready",
				};
			});
			shown = {
				calendar: { ...calendar, doors },
				viewer: {
					banned: false,
					fullRewards: true,
					keepsake: null,
					opened: open ? today : today - 1,
					playedTodaySeconds: 2400,
					snowAllowance: 0,
					streak: { from: 1, intact: true },
					totalPlaySeconds: 360_000,
				},
			};
			return shown;
		};
		return {
			reads: { "/api/advent": read },
			writes: [
				{
					answer: ([, day]) => {
						open = true;
						return {
							alreadyOpened: false,
							day: Number(day),
							keepsake: null,
							paid: reward,
							reduced: false,
							state: read(shown ?? { calendar: null, viewer: null }),
						};
					},
					method: "POST",
					path: OPEN_DOOR,
				},
			],
		};
	};
}

const santaItem = (look) => ({
	...ITEMS[look],
	id: `test-copy-${look}`,
	itemId: `test-item-${look}`,
	type: look === "card" ? "Consumable" : "Cosmetic",
	valueCents: 5000,
});

const OPEN_PARCEL = /^\/api\/secret-santa\/parcel\/open$/;

/** The live event moved to opening day, with a gift for the test player. */
function santa(looks, startsOpen = false) {
	return () => {
		let open = startsOpen;
		let event = null;
		const state = () => {
			const at = Date.parse(event.schedule.opensAt);
			const day = (hours) => new Date(at + hours * 3_600_000).toISOString();
			return {
				event: { ...event, stage: "open" },
				now: day(12),
				viewer: {
					entry: { matchedAt: day(-24), state: "matched" },
					incoming: {
						autoDelivered: false,
						canOpen: !open,
						card: open ? "Merry Christmas! See you on the server." : null,
						id: "test-parcel-in",
						items: open ? looks.map(santaItem) : null,
						openedAt: open ? day(12) : null,
						paper: "candy",
						santa: open
							? { avatar: "", name: "Test Santa", profileHref: null }
							: null,
						state: open ? "opened" : "wrapped",
					},
					outgoing: {
						canChange: false,
						canUnwrap: false,
						card: "Have a good one.",
						id: "test-parcel-out",
						items: [santaItem("card")],
						openedAt: null,
						paper: "pine",
						returnedReason: null,
						state: "wrapped",
						wrappedAt: day(-48),
					},
					recipient: {
						avatar: "",
						name: "Test Player",
						profileHref: null,
					},
					staff: false,
				},
			};
		};
		return {
			reads: {
				"/api/secret-santa/state": (live) => {
					event = live.event;
					return event ? state() : live;
				},
			},
			writes: [
				{
					answer: () => {
						open = true;
						return state();
					},
					method: "POST",
					path: OPEN_PARCEL,
				},
			],
		};
	};
}

export const FIXTURES = {
	"advent-card": advent([adventItem("card")]),
	"advent-opened": advent([adventItem("unusual")], true),
	"advent-strange": advent([adventItem("strange")]),
	"advent-token": advent([{ amount: 25, kind: "gems" }]),
	"advent-unusual": advent([adventItem("unusual")]),
	santa: santa(["unusual", "strange", "card"]),
	"santa-opened": santa(["unusual", "strange", "card"], true),
};

/** The named sets ("advent-token santa") as one; an unknown name throws. */
export function fixturesFor(names) {
	const sets = names.map((name) => {
		if (!Object.hasOwn(FIXTURES, name)) {
			throw new Error(
				`no test data "${name}" (${Object.keys(FIXTURES).join(", ")})`
			);
		}
		return FIXTURES[name]();
	});
	return {
		reads: Object.assign({}, ...sets.map((set) => set.reads)),
		writes: sets.flatMap((set) => set.writes),
	};
}
