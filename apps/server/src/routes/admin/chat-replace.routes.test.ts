// Chat replacements over HTTP (#177): moderators add, change and remove rules,
// players can't, and each change is in the staff log.
import { describe, expect, test } from "bun:test";
import type {
	ChatReplaceRule,
	ChatReplaceRules,
} from "@hype/contracts/chat-replace";
import { ServerLogModel } from "@hype/db";

import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();
const PATH = "/api/admin/chat-replace";
const body = {
	enabled: true,
	mode: "word",
	pattern: "ez",
	replacement: "good game",
};

const list = async () => {
	const res = await call("GET", PATH, { user: staff.mod });
	return ((await res.json()) as ChatReplaceRules).items;
};

describe("chat replacements", () => {
	test("a moderator adds, changes and removes a rule", async () => {
		const player = await makeUser("user");
		expect((await call("GET", PATH, { user: player })).status).toBe(403);
		expect((await call("POST", PATH, { body, user: player })).status).toBe(403);

		const made = await call("POST", PATH, { body, user: staff.mod });
		expect(made.status).toBe(201);
		const { id } = (await made.json()) as ChatReplaceRule;
		expect(await list()).toMatchObject([{ ...body, id }]);

		const again = await call("POST", PATH, {
			body: { ...body, pattern: "EZ" },
			user: staff.mod,
		});
		expect(again.status).toBe(409);

		const off = await call("PUT", `${PATH}/${id}`, {
			body: { ...body, enabled: false },
			user: staff.mod,
		});
		expect(off.status).toBe(200);
		expect(await off.json()).toMatchObject({ enabled: false, id });

		const remove = () => call("DELETE", `${PATH}/${id}`, { user: staff.mod });
		expect((await remove()).status).toBe(200);
		expect((await remove()).status).toBe(404);
		expect(await list()).toEqual([]);

		const logged = await ServerLogModel.countDocuments({
			message: { $regex: `chat replacement .*\\(${id}\\)` },
		});
		expect(logged).toBe(3);
	});

	test("refuses a rule that is no plain line or has colour codes", async () => {
		for (const wrong of [
			{ pattern: "one\ntwo" },
			{ replacement: "{red}hi" },
			{ mode: "regex" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time
			const res = await call("POST", PATH, {
				body: { ...body, ...wrong },
				user: staff.mod,
			});
			expect(res.status).toBe(400);
		}
	});
});
