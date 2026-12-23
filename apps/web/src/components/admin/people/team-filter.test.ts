/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { TeamGrant, TeamMember } from "@hype/contracts/staff-people";

import {
	filterTeam,
	sortTeam,
	steamId64From,
	teamRoleOptions,
	teamSortOf,
	teamSortOptions,
} from "./team-filter";

const member = (
	id: string,
	name: string,
	role: string,
	{
		grant,
		...extra
	}: Partial<Omit<TeamMember, "grant">> & { grant?: Partial<TeamGrant> } = {}
): TeamMember => ({
	grant: { expiresAt: null, flags: "", nickname: "", servers: ["*"], ...grant },
	id,
	image: null,
	level: 1,
	name,
	nextLevelXp: 100,
	rank: "recruit",
	rankName: "Recruit",
	role,
	steamId: `7656119800000000${id}`,
	today: { cap: 400, xp: 0 },
	xp: 0,
	...extra,
});

const zed = member("1", "zed", "root", { xp: 50 });
const anna = member("2", "Anna", "admin", {
	grant: { nickname: "Sunny" },
	xp: 900,
});
const Bo = member("3", "Bo", "mod", {
	grant: { expiresAt: "2027-03-01T00:00:00.000Z" },
	steamId: "76561198000004321",
	today: { cap: 400, xp: 30 },
});
const carl = member("4", "carl", "mod", {
	grant: { expiresAt: "2026-12-10T00:00:00.000Z" },
});
const TEAM = [zed, anna, Bo, carl];

const names = (rows: TeamMember[]) => rows.map((r) => r.name);

describe("steamId64From", () => {
	test("Steam3 and Steam2 become SteamID64", () => {
		expect(steamId64From("[U:1:39738593]")).toBe("76561198000004321");
		expect(steamId64From("U:1:39738593")).toBe("76561198000004321");
		expect(steamId64From("STEAM_0:1:19869296")).toBe("76561198000004321");
		expect(steamId64From("steam_1:1:19869296")).toBe("76561198000004321");
	});

	test("anything else is not a SteamID in another format", () => {
		expect(steamId64From("76561198000004321")).toBeNull();
		expect(steamId64From("anna")).toBeNull();
		expect(steamId64From("")).toBeNull();
	});
});

describe("filterTeam", () => {
	test("empty search keeps everyone", () => {
		expect(filterTeam(TEAM, "")).toBe(TEAM);
		expect(filterTeam(TEAM, "   ")).toBe(TEAM);
	});

	test("by name, without regard to case", () => {
		expect(names(filterTeam(TEAM, "AN"))).toEqual(["Anna"]);
		expect(names(filterTeam(TEAM, "zed"))).toEqual(["zed"]);
	});

	test("by nickname", () => {
		expect(names(filterTeam(TEAM, "sunny"))).toEqual(["Anna"]);
	});

	test("by role, in the words the page uses", () => {
		expect(names(filterTeam(TEAM, "owner"))).toEqual(["zed"]);
		expect(names(filterTeam(TEAM, "moderator"))).toEqual(["Bo", "carl"]);
		expect(names(filterTeam(TEAM, "mod"))).toEqual(["Bo", "carl"]);
		expect(names(filterTeam(TEAM, "admin"))).toEqual(["Anna"]);
	});

	test("by SteamID64 (part or whole) and by other SteamID formats", () => {
		expect(names(filterTeam(TEAM, "76561198000004321"))).toEqual(["Bo"]);
		expect(names(filterTeam(TEAM, "0004321"))).toEqual(["Bo"]);
		expect(names(filterTeam(TEAM, "[U:1:39738593]"))).toEqual(["Bo"]);
		expect(names(filterTeam(TEAM, "STEAM_0:1:19869296"))).toEqual(["Bo"]);
	});

	test("every word must match", () => {
		expect(names(filterTeam(TEAM, "mod carl"))).toEqual(["carl"]);
		expect(filterTeam(TEAM, "mod anna")).toEqual([]);
		expect(filterTeam(TEAM, "nobody")).toEqual([]);
	});
});

describe("sortTeam", () => {
	test("name: A to Z without regard to case", () => {
		expect(names(sortTeam(TEAM, "name"))).toEqual([
			"Anna",
			"Bo",
			"carl",
			"zed",
		]);
	});

	test("ends: soonest first, permanent roles last (by name)", () => {
		expect(names(sortTeam(TEAM, "ends"))).toEqual([
			"carl",
			"Bo",
			"Anna",
			"zed",
		]);
	});

	test("ends: an end decades away counts as permanent", () => {
		const Al = member("5", "Al", "admin", {
			grant: { expiresAt: "2098-12-31T00:00:00.000Z" },
		});
		expect(names(sortTeam([zed, Al, Bo], "ends"))).toEqual(["Bo", "Al", "zed"]);
	});

	test("role: owners, admins, moderators, each by name", () => {
		expect(names(sortTeam(TEAM, "role"))).toEqual([
			"zed",
			"Anna",
			"Bo",
			"carl",
		]);
	});

	test("xp and today: most first, ties by name", () => {
		expect(names(sortTeam(TEAM, "xp"))).toEqual(["Anna", "zed", "Bo", "carl"]);
		expect(names(sortTeam(TEAM, "today"))).toEqual([
			"Bo",
			"Anna",
			"carl",
			"zed",
		]);
	});

	test("does not change the list it was given", () => {
		const before = [...TEAM];
		sortTeam(TEAM, "ends");
		expect(TEAM).toEqual(before);
	});

	test("teamSortOf falls back to role; the end of a role is for owners", () => {
		expect(teamSortOf("ends", true)).toBe("ends");
		expect(teamSortOf("ends", false)).toBe("role");
		expect(teamSortOf("anything", true)).toBe("role");
		expect(teamSortOptions(false).some((o) => o.value === "ends")).toBe(false);
	});
});

describe("filterTeam by role", () => {
	test("only that role, together with the search", () => {
		expect(names(filterTeam(TEAM, "", "mod"))).toEqual(["Bo", "carl"]);
		expect(names(filterTeam(TEAM, "bo", "mod"))).toEqual(["Bo"]);
		expect(filterTeam(TEAM, "anna", "mod")).toEqual([]);
		expect(filterTeam(TEAM, "", "all")).toHaveLength(4);
	});
});

describe("teamRoleOptions", () => {
	test("everyone, then only the roles somebody has", () => {
		expect(teamRoleOptions(TEAM)).toEqual([
			{ count: 4, label: "All staff", value: "all" },
			{ count: 1, label: "Owners", value: "root" },
			{ count: 1, label: "Admins", value: "admin" },
			{ count: 2, label: "Moderators", value: "mod" },
		]);
		expect(teamRoleOptions([zed, anna]).map((o) => o.value)).toEqual([
			"all",
			"root",
			"admin",
		]);
	});
});
