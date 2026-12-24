// Accepting a staff member's follow up over HTTP (#407): root only, needs an
// Idempotency-Key, a retry is replayed and a second accept is a conflict.
import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { ActivityResponse, ServerLogRow } from "@hype/contracts/admin";
import type { StaffProfileView } from "@hype/contracts/staff-profile";
import { NotificationModel, ServerLogModel } from "@hype/db";

import { errorCode, type TestRequest } from "../../testing/test-client";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, staff } = await loadParityAdminSuite();

/** A follow up the mod sent in; returns the log's id. */
async function submittedLog() {
	const log = await ServerLogModel.create({
		actorId: staff.mod.id,
		explanation: "He was spamming.",
		message: "kicked a player",
		status: "submitted",
	});
	return String(log._id);
}

const accept = (id: string, request: TestRequest = {}) =>
	call("POST", `/api/admin/activity/${id}/review`, {
		body: { action: "accept" },
		...request,
	});

const notices = (id: string) =>
	NotificationModel.countDocuments({
		"payload.logId": id,
		recipientId: staff.mod.id,
		type: "admin.followup.accept",
	});

async function getAsRoot<T>(path: string): Promise<T> {
	const res = await call("GET", path, { user: staff.root });
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}

describe("accepting a follow up", () => {
	test("only root may, and only with an Idempotency-Key", async () => {
		const id = await submittedLog();
		expect((await accept(id)).status).toBe(401);
		expect((await accept(id, { user: staff.mod })).status).toBe(403);
		expect((await accept(id, { user: staff.admin })).status).toBe(403);
		const noKey = await accept(id, { key: null, user: staff.root });
		expect(noKey.status).toBe(400);
		expect(await errorCode(noKey)).toBe("IDEMPOTENCY_KEY_REQUIRED");
		const log = await ServerLogModel.findById(id).lean();
		expect(log?.status).toBe("submitted");
		expect(await notices(id)).toBe(0);
	});

	test("a retry is replayed, a second accept is a 409, one notice", async () => {
		const id = await submittedLog();
		const key = randomUUID();
		const first = await accept(id, { key, user: staff.root });
		expect(first.status).toBe(200);
		const { log } = (await first.json()) as { log: ServerLogRow };
		expect(log).toMatchObject({ id, status: "accepted" });

		const retry = await accept(id, { key, user: staff.root });
		expect(retry.status).toBe(200);
		expect(retry.headers.get("idempotent-replayed")).toBe("true");
		const second = await accept(id, { user: staff.root });
		expect(second.status).toBe(409);
		expect(await errorCode(second)).toBe("INVALID_STATUS");
		expect(await notices(id)).toBe(1);
	});

	test("it shows as accepted in the team, log and profile history", async () => {
		const id = await submittedLog();
		expect((await accept(id, { user: staff.root })).status).toBe(200);

		const team = await getAsRoot<Extract<ActivityResponse, { view: "team" }>>(
			"/api/admin/activity?view=team"
		);
		expect(team.queue.map((r) => r.id)).not.toContain(id);
		expect(team.past.find((r) => r.id === id)?.status).toBe("accepted");

		const logs = await getAsRoot<{ items: ServerLogRow[] }>(
			"/api/admin/logs?status=accepted"
		);
		expect(logs.items.map((r) => r.id)).toContain(id);
		expect(logs.items.every((r) => r.status === "accepted")).toBe(true);

		const profile = await getAsRoot<StaffProfileView>(
			`/api/admin/staff-profile/${staff.mod.id}`
		);
		expect(profile.followups?.rows.find((r) => r.id === id)).toMatchObject({
			state: "reviewed",
			status: "accepted",
		});
	});
});
