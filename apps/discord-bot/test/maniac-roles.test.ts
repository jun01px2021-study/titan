// The Maniac roles the bot makes itself (#779), against a fake backend and a
// fake Discord: made once with no permissions, reported, never a role that is
// not the bot's changed or deleted. The members' roles are in
// community.test.ts.
import { describe, expect, test } from "bun:test";

import { createRoleSync } from "../src/role-sync";

const GUILD = "900000000000000001";
const HOUR = 60 * 60_000;
const DISCORD_EPOCH = 1_420_070_400_000;
const NOW = Date.UTC(2026, 0, 5, 12);
/** Anything that looks like a Discord id. */
const AN_ID = /\d{15}/;
/** A role id made at `time`. */
const idAt = (time: number, n = 0) =>
	String(BigInt(time - DISCORD_EPOCH) * 4_194_304n + BigInt(n));

const COLOR = 0xff_6a_3d;
const SCOUT = {
	color: COLOR,
	name: "Scout Maniac",
	since: NOW - HOUR,
	title: "scout",
};
const EVERYONE = { color: 0, id: GUILD, name: "@everyone", permissions: "104" };

interface Role {
	color: number;
	id: string;
	name: string;
	permissions: string;
}

interface Setup {
	maniac?: unknown;
	/** Members due for a check, who should have no managed role. */
	members?: string[];
	/** Status Discord answers with, by "METHOD path"; 200 when null. */
	refuse?: (call: string) => number | null;
	/** Fails the backend's report route while true. */
	reportsFail?: () => boolean;
	roles?: Role[];
}

function setup({
	maniac,
	members = [],
	refuse,
	reportsFail,
	roles = [EVERYONE],
}: Setup = {}) {
	const calls: string[] = [];
	const bodies: unknown[] = [];
	const logs: string[] = [];
	const reports: unknown[] = [];
	let time = NOW;
	const sync = createRoleSync({
		backend: (path, body) => {
			if (path === "/roles/due") {
				return Promise.resolve({
					enabled: true,
					managed: [],
					members: members.map((discordId) => ({ discordId, roles: [] })),
					...(maniac === undefined ? {} : { maniac }),
				});
			}
			if (reportsFail?.()) {
				return Promise.reject(new Error("backend answered 503"));
			}
			reports.push([path, body]);
			return Promise.resolve({ enabled: true });
		},
		botToken: "fake-bot-token-never-logged",
		fetch: (input, init) => {
			const path = new URL(input).pathname.replace(
				`/api/v10/guilds/${GUILD}/`,
				""
			);
			const call = `${init?.method} ${path}`;
			calls.push(call);
			const status = refuse?.(call);
			if (status) {
				return Promise.resolve(Response.json({}, { status }));
			}
			if (init?.method !== "POST") {
				return Promise.resolve(Response.json(roles));
			}
			const body = JSON.parse(String(init.body)) as Omit<Role, "id">;
			bodies.push(body);
			const role = { ...body, id: idAt(time, roles.length) };
			roles.push(role);
			return Promise.resolve(Response.json(role));
		},
		guildId: GUILD,
		log: (line) => logs.push(line),
		now: () => time,
	});
	return {
		bodies,
		calls,
		later: (ms: number) => {
			time += ms;
		},
		logs,
		reports,
		sync,
	};
}

const made = (roleId: string) => [
	"/roles/maniac",
	{ roleId, state: "made", title: "scout" },
];

describe("the Maniac roles", () => {
	test("no call to Discord when the backend asks for none", async () => {
		for (const maniac of [
			undefined,
			null,
			{ check: [], make: [] },
			{ make: [{ name: "Scout Maniac" }, null] },
		]) {
			const { calls, logs, sync } = setup({ maniac });
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			await sync.pass();
			expect(calls).toEqual([]);
			expect(logs).toEqual([]);
		}
	});

	test("makes a missing role with a colour and no permissions", async () => {
		const { bodies, calls, logs, reports, sync } = setup({
			maniac: { check: [], make: [SCOUT] },
		});
		await sync.pass();
		expect(calls).toEqual(["GET roles", "POST roles"]);
		expect(bodies).toEqual([
			{
				color: COLOR,
				hoist: false,
				mentionable: false,
				name: "Scout Maniac",
				permissions: "0",
			},
		]);
		expect(reports).toEqual([made(idAt(NOW, 1))]);
		expect(logs).toEqual(['presence: roles: made the role "Scout Maniac"']);
		expect(logs.join()).not.toMatch(AN_ID);
	});

	test("a lost report does not make a second role", async () => {
		let down = true;
		const { calls, later, logs, reports, sync } = setup({
			maniac: { check: [], make: [SCOUT] },
			reportsFail: () => down,
		});
		await sync.pass();
		expect(reports).toEqual([]);
		expect(logs.at(-1)).toBe(
			"presence: roles: Maniac roles: backend answered 503"
		);
		down = false;
		later(HOUR);
		await sync.pass();
		expect(calls).toEqual(["GET roles", "POST roles", "GET roles"]);
		expect(reports).toEqual([made(idAt(NOW, 1))]);
	});

	test("a role somebody else made is left alone", async () => {
		const id = idAt(NOW, 9);
		const ours = { color: COLOR, id, name: SCOUT.name, permissions: "0" };
		for (const role of [
			{ ...ours, permissions: "8" },
			{ ...ours, color: 0 },
			{ ...ours, name: "scout maniac" },
			// Older than the first time the backend asked.
			{ ...ours, id: idAt(SCOUT.since - HOUR) },
		]) {
			const { calls, reports, sync } = setup({
				maniac: { check: [], make: [SCOUT] },
				roles: [EVERYONE, role],
			});
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			await sync.pass();
			expect(calls).toEqual(["GET roles", "POST roles"]);
			expect(reports).toEqual([made(idAt(NOW, 2))]);
		}
	});

	test("reports whether the roles it made are still there", async () => {
		const kept = { color: 1, id: idAt(NOW), name: "Medics", permissions: "0" };
		const maniac = {
			check: [
				{ roleId: kept.id, title: "medic" },
				{ roleId: idAt(NOW, 5), title: "spy" },
			],
			make: [],
		};
		const { calls, reports, sync } = setup({
			maniac,
			roles: [EVERYONE, kept],
		});
		await sync.pass();
		expect(calls).toEqual(["GET roles"]);
		expect(reports).toEqual([
			["/roles/maniac", { roleId: kept.id, state: "kept", title: "medic" }],
			["/roles/maniac", { roleId: idAt(NOW, 5), state: "gone", title: "spy" }],
		]);

		// An answer that is not the server's list never means "deleted".
		const odd = setup({ maniac, roles: [] });
		await odd.sync.pass();
		expect(odd.reports).toEqual([]);
	});

	test("a refusal is logged once and tried again after an hour", async () => {
		const { calls, later, logs, reports, sync } = setup({
			maniac: { check: [], make: [SCOUT] },
			refuse: (call) => (call === "POST roles" ? 403 : null),
		});
		await sync.pass();
		later(HOUR - 1);
		await sync.pass();
		expect(calls).toEqual(["GET roles", "POST roles"]);
		later(1);
		await sync.pass();
		expect(calls).toHaveLength(4);
		expect(reports).toEqual([]);
		expect(logs).toHaveLength(1);
		expect(logs[0]).toContain("Manage Roles");
	});

	test("the members get their other roles all the same", async () => {
		const member = "900000000000000099";
		const round = async (status: number) => {
			const { calls, logs, sync } = setup({
				maniac: { check: [], make: [SCOUT] },
				members: [member],
				refuse: (call) => (call === "GET roles" ? status : null),
			});
			await sync.pass();
			return { calls, logs };
		};
		const look = `GET members/${member}`;
		expect((await round(500)).calls).toEqual(["GET roles", look]);
		expect((await round(403)).calls).toEqual(["GET roles", look]);
		// Told to slow down, the whole round ends.
		expect(await round(429)).toEqual({
			calls: ["GET roles"],
			logs: ["presence: roles: waiting: discord answered 429"],
		});
	});
});
