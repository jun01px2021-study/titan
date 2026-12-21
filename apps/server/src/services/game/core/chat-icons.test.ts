import { describe, expect, test } from "bun:test";

import { NO_GAME_ADMIN_BADGE } from "../../titles/game-tag";
import { gameRoleBadges } from "./chat-icons";

const WARDEN = { level: 7, rank: "warden", rankName: "Warden" };
const glyphs = (parts: readonly { glyph: string }[]) =>
	parts.map((p) => p.glyph).join("");

describe("game chat icons (#1241, #1242)", () => {
	test("staff wear their rank's icon, contributors their level's", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: WARDEN,
			choices: {},
			contributorLevel: 4,
			role: "mod",
		});
		expect(adminBadge).toEqual(WARDEN);
		expect(chatIcons.staff).toEqual([{ color: "2B7FD0", glyph: "★" }]);
		expect(glyphs(chatIcons.contributor)).toBe("✧★✧");
	});

	test("staff without admin XP wear the role's star, players none", () => {
		const admin = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 0,
			role: "root",
		});
		expect(admin.chatIcons).toEqual({
			contributor: [],
			staff: [{ color: "EB2B2B", glyph: "★" }],
		});
		const player = gameRoleBadges({
			adminBadge: NO_GAME_ADMIN_BADGE,
			choices: null,
			contributorLevel: 0,
			role: "user",
		});
		expect(player.chatIcons).toEqual({ contributor: [], staff: [] });
	});

	test("hidden levels fall back to the plain icons", () => {
		const { adminBadge, chatIcons } = gameRoleBadges({
			adminBadge: WARDEN,
			choices: { hideAdminLevel: true, hideContributorLevel: true },
			contributorLevel: 5,
			role: "mod",
		});
		expect(adminBadge).toEqual(NO_GAME_ADMIN_BADGE);
		expect(chatIcons.staff).toEqual([{ color: "4169E1", glyph: "★" }]);
		expect(chatIcons.contributor).toEqual([{ color: "EB2B2B", glyph: "☆" }]);
	});

	test("undercover staff show no icon and no admin badge", () => {
		expect(
			gameRoleBadges({
				adminBadge: WARDEN,
				choices: { undercover: true },
				contributorLevel: 3,
				role: "admin",
			})
		).toEqual({
			adminBadge: NO_GAME_ADMIN_BADGE,
			chatIcons: { contributor: [], staff: [] },
		});
	});
});
