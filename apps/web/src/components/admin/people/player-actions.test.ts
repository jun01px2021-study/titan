import { describe, expect, test } from "bun:test";
import type { AdminUserDetail } from "@hype/contracts/admin";

import { playerActions } from "./player-actions";

const DAY = 86_400_000;
const until = (days: number) => new Date(Date.now() + days * DAY).toISOString();

type Player = Parameters<typeof playerActions>[0];

function player({
	accountMove = null as AdminUserDetail["accountMove"],
	banned = false,
	plusLifetime = false,
	plusUntil = null as string | null,
	role = "user",
	serverBan = undefined as AdminUserDetail["serverBan"],
} = {}): Player {
	return {
		accountMove,
		profile: { plusLifetime, plusUntil },
		serverBan,
		staff: null,
		user: { banned, id: "player", role },
	} as unknown as Player;
}

const as = (role: string, id = "staff") => ({ id, role });

describe("actions on a player's staff page (#1702)", () => {
	test("a moderator never sees Titan+, balance, role or season", () => {
		expect(playerActions(player(), as("mod"))).toEqual(["ban"]);
		expect(playerActions(player({ plusUntil: until(5) }), as("mod"))).toEqual([
			"ban",
		]);
	});

	test("an admin gives Titan+, and extends or ends a running one", () => {
		expect(playerActions(player(), as("admin"))).toEqual([
			"grant-plus",
			"balance",
			"season",
			"sign-out",
			"ban",
		]);
		expect(
			playerActions(player({ plusUntil: until(-5) }), as("admin"))
		).not.toContain("end-plus");
		const running = playerActions(player({ plusUntil: until(5) }), as("admin"));
		expect(running).toContain("grant-plus");
		expect(running).toContain("end-plus");
	});

	test("Titan+ for life can only be ended", () => {
		const actions = playerActions(
			player({ plusLifetime: true, plusUntil: until(9999) }),
			as("root")
		);
		expect(actions).not.toContain("grant-plus");
		expect(actions).toContain("end-plus");
	});

	test("staff have Titan+ with their role: nothing to give or end", () => {
		const actions = playerActions(player({ role: "mod" }), as("root"));
		expect(actions).not.toContain("grant-plus");
		expect(actions).not.toContain("end-plus");
	});

	test("nobody bans, signs out or promotes themselves or a higher role", () => {
		expect(playerActions(player(), as("root", "player"))).toEqual([
			"grant-plus",
			"balance",
			"season",
		]);
		expect(playerActions(player({ role: "admin" }), as("mod"))).toEqual([]);
	});

	test("a banned player can be unbanned; a game ban can also be widened", () => {
		expect(playerActions(player({ banned: true }), as("mod"))).toEqual([
			"unban",
		]);
		const serverBan = { expiresAt: null, reason: "", servers: ["tf2-1"] };
		expect(playerActions(player({ serverBan }), as("mod"))).toEqual([
			"unban",
			"ban",
		]);
	});

	test("only an owner moves a player to another Steam account (#246)", () => {
		expect(playerActions(player(), as("root")).at(-1)).toBe("move");
		expect(playerActions(player(), as("admin"))).not.toContain("move");
		expect(playerActions(player(), as("root", "player"))).not.toContain("move");
	});

	test("staff and banned players cannot be moved", () => {
		const serverBan = { expiresAt: null, reason: "", servers: ["tf2-1"] };
		for (const stays of [
			player({ role: "mod" }),
			player({ banned: true }),
			player({ serverBan }),
		]) {
			expect(playerActions(stays, as("root"))).not.toContain("move");
		}
	});

	test("nothing is left to do on the account a move locked", () => {
		const accountMove = { locked: true } as AdminUserDetail["accountMove"];
		const locked = player({ accountMove, banned: true });
		expect(playerActions(locked, as("root"))).toEqual([]);
	});
});
