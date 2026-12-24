// Browser mock of the signed-in account.
import { OWN_SITE_THEME_ITEM } from "@hype/contracts/site-themes";
import type { ThemeLook } from "@hype/contracts/theme-look";

import type { Account } from "./types";

const OWN_LOOK: ThemeLook = {
	day: { button: "#1d6a4a", card: "#e4f1ea", page: "#f4faf7", text: "#10241b" },
	motion: "none",
	night: {
		button: "#7cc7ff",
		card: "#1d2530",
		page: "#10161e",
		text: "#ecf2f8",
	},
	pieces: {},
	scene: { id: "autumn", kind: "drawn" },
};

/** `big-balances`: amounts past 10,000, which the site shows short. */
const mockBalances = (
	scenarios: ReadonlySet<string>
): Record<string, number> =>
	scenarios.has("big-balances")
		? {
				credits: 123_456_789,
				gems: 48_250,
				luckycoins: 12_904,
				tickets: 11_250,
				tokens: 3,
			}
		: { credits: 125_050, gems: 340, luckycoins: 12, tickets: 28, tokens: 3 };

/** `age-unanswered`: a new account; `age-under16`: one that said so before. */
function mockBracket(scenarios: ReadonlySet<string>) {
	if (scenarios.has("age-unanswered")) {
		return null;
	}
	return scenarios.has("age-under16") ? "under16" : "18plus";
}

/**
 * What the account wears. `worn-look`: dressed up (#1604); the chat's players in
 * site/mock-api.ts. `site-theme`: a site theme (#1784); `own-site-theme`: a
 * design of the member's own (#1947).
 */
function mockFlair(scenarios: ReadonlySet<string>): Account["flair"] {
	if (scenarios.has("site-theme")) {
		return { siteTheme: "site-mann-co" };
	}
	if (scenarios.has("own-site-theme")) {
		return {
			siteOwn: { id: "65a000000000000000000001", look: OWN_LOOK },
			siteTheme: OWN_SITE_THEME_ITEM,
		};
	}
	return scenarios.has("worn-look")
		? { backdrop: "backdrop-dusk", frame: "frame-ring", hat: "hat-party" }
		: null;
}

/** The account; `staff` makes it a moderator. */
export const createMockMe = (scenarios: ReadonlySet<string>): Account => ({
	age: { bracket: mockBracket(scenarios) },
	balances: mockBalances(scenarios),
	flair: mockFlair(scenarios),
	level: 42,
	levelProgress: 0.64,
	// `playing` (mock-game.ts): in a game on the first mock server (#758).
	playing: scenarios.has("playing")
		? { address: "203.0.113.10:27015", country: "SG", server: "Titan SEA #1" }
		: null,
	plus: true,
	profile: { plusUntil: "2099-01-01T00:00:00.000Z" },
	unreadNotifications: 3,
	user: {
		id: "u1",
		image: null,
		name: "Heavy Weapons Guy",
		role: scenarios.has("staff") ? "mod" : "user",
		steamId: "76561198000000000",
	},
});
