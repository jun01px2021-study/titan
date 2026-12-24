// The quote of the day over HTTP (#195): moderators add, change and remove
// quotes, players can't, and /dailies shows today's.
import { describe, expect, test } from "bun:test";
import type {
	StaffDailyQuote,
	StaffDailyQuotes,
} from "@hype/contracts/daily-quotes";
import type { DailiesState } from "@hype/contracts/progression";

import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();
const PATH = "/api/admin/daily-quotes";
const quote = { speaker: "Heavy", text: "I am bulletproof!" };

describe("daily quotes", () => {
	test("a moderator adds, changes and removes a quote", async () => {
		const player = await makeUser("user");
		const body = { ...quote, enabled: true };
		expect((await call("GET", PATH, { user: player })).status).toBe(403);
		expect((await call("POST", PATH, { body, user: player })).status).toBe(403);

		const made = await call("POST", PATH, { body, user: staff.mod });
		expect(made.status).toBe(201);
		const { id } = (await made.json()) as StaffDailyQuote;

		const shown = async () => {
			const res = await call("GET", "/api/progression/dailies", {
				user: player,
			});
			expect(res.status).toBe(200);
			return ((await res.json()) as DailiesState).quote;
		};
		expect(await shown()).toEqual(quote);

		const changed = await call("PUT", `${PATH}/${id}`, {
			body: { ...body, enabled: false },
			user: staff.mod,
		});
		expect(changed.status).toBe(200);
		expect(await changed.json()).toMatchObject({ enabled: false, today: true });

		const remove = () => call("DELETE", `${PATH}/${id}`, { user: staff.mod });
		expect((await remove()).status).toBe(200);
		expect((await remove()).status).toBe(404);
		expect(await shown()).toBeNull();
		const list = await call("GET", PATH, { user: staff.mod });
		expect(((await list.json()) as StaffDailyQuotes).items).toEqual([]);
	});

	test("refuses a text that is not one plain line", async () => {
		const res = await call("POST", PATH, {
			body: { ...quote, enabled: true, text: "one\ntwo" },
			user: staff.mod,
		});
		expect(res.status).toBe(400);
	});
});
