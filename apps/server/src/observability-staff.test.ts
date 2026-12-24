// The staff audit trail: explicit entries, the generic fallback, and the
// route-table coverage.
import { describe, expect, test } from "bun:test";

import {
	admin,
	app,
	call,
	member,
	registerObservabilitySuite,
} from "./observability.fixtures";

const { ForumThreadModel, GAME_SERVER_REGIONS, mongoose, ServerLogModel } =
	await import("@hype/db");
const { hasRole } = await import("@hype/auth");
const { routeMetaOf } = await import("./lib/route-meta");
const { isStaffAudited } = await import("./lib/staff-audit");
const GENERIC_TOPIC_ENTRY = /POST \/api\/support\/admin\/help\/categories/;
const SPECIFIC_STOCK_ENTRY = /set key stock: priceCents/;

registerObservabilitySuite();

describe("staff audit trail", () => {
	test("a staff mutation without its own entry gets a generic one", async () => {
		const res = await call("POST", "/api/support/admin/help/categories", {
			body: { name: "Audit topic" },
			user: admin,
		});
		expect(res.status).toBe(201);
		const row = await ServerLogModel.findOne({
			actorId: admin.id,
			message: GENERIC_TOPIC_ENTRY,
		}).lean();
		expect(row?.message).toContain(`<${admin.steamId}>`);
	});

	test("value routes write their own entry (stock: old → new), not the generic one", async () => {
		const res = await call("PUT", "/api/commerce/admin/stock", {
			body: { priceCents: 199, type: "key" },
			user: admin,
		});
		expect(res.status).toBe(200);
		const rows = await ServerLogModel.find({ actorId: admin.id }).lean();
		expect(rows.some((r) => SPECIFIC_STOCK_ENTRY.test(r.message))).toBe(true);
		expect(
			rows.some((r) => r.message.includes("PUT /api/commerce/admin/stock"))
		).toBe(false);
	});

	test("denied and failed staff requests are not logged", async () => {
		const before = await ServerLogModel.countDocuments({});
		expect(
			(
				await call("PUT", "/api/commerce/admin/stock", {
					body: { type: "key" },
					user: member,
				})
			).status
		).toBe(403);
		expect(
			(
				await call("PUT", "/api/commerce/admin/stock", {
					body: { type: "nope" },
					user: admin,
				})
			).status
		).toBe(400);
		expect(await ServerLogModel.countDocuments({})).toBe(before);
	});

	test("game server registration and token rotation are attributed", async () => {
		const res = await call("POST", "/api/servers/admin/registry", {
			body: { address: "10.0.0.1:27015", region: GAME_SERVER_REGIONS[0] },
			headers: { "idempotency-key": crypto.randomUUID() },
			user: admin,
		});
		expect(res.status).toBe(201);
		const { server } = (await res.json()) as { server: { _id: string } };
		expect(
			(
				await call("POST", `/api/servers/admin/registry/${server._id}/token`, {
					headers: { "idempotency-key": crypto.randomUUID() },
					user: admin,
				})
			).status
		).toBe(200);
		const messages = (
			await ServerLogModel.find({ actorId: admin.id }).lean()
		).map((r) => r.message);
		expect(messages.some((m) => m.includes("registered game server"))).toBe(
			true
		);
		expect(
			messages.some((m) =>
				m.includes(`rotated the plugin token of game server ${server._id}`)
			)
		).toBe(true);
	});

	test("forum moderation stores the moderator and logs it", async () => {
		const thread = await ForumThreadModel.create({
			authorId: new mongoose.Types.ObjectId(member.id),
			steamId: member.steamId,
			title: "Locked soon",
		});
		const res = await call(
			"PATCH",
			`/api/forum/threads/${thread._id}/moderation`,
			{ body: { locked: true }, user: admin }
		);
		expect(res.status).toBe(200);
		const after = await ForumThreadModel.findById(thread._id).lean();
		expect(String(after?.moderatedById)).toBe(admin.id);
		expect(
			await ServerLogModel.exists({
				actorId: admin.id,
				message: new RegExp(`moderated forum thread ${thread._id}`),
			})
		).toBeTruthy();
	});

	test("every staff mutation route runs through the audit trail", () => {
		const MUTATING = new Set(["DELETE", "PATCH", "POST", "PUT"]);
		const prefixes: { audited: boolean; prefix: string; staff: boolean }[] = [];
		const chains = new Map<string, { audited: boolean; staff: boolean }>();
		for (const route of app.routes) {
			if (!route.path.startsWith("/api/")) {
				continue;
			}
			const meta = routeMetaOf(route.handler);
			const staff =
				meta?.kind === "auth" &&
				["mod", "admin", "root"].some((r) => r === meta.role) &&
				hasRole(meta.role, "mod");
			const audited = isStaffAudited(route.handler);
			if (route.path.endsWith("/*")) {
				if (staff || audited) {
					prefixes.push({ audited, prefix: route.path.slice(0, -2), staff });
				}
				continue;
			}
			if (!MUTATING.has(route.method)) {
				continue;
			}
			const key = `${route.method} ${route.path}`;
			const chain = chains.get(key) ?? { audited: false, staff: false };
			chain.audited ||= audited;
			chain.staff ||= staff;
			chains.set(key, chain);
		}
		const unaudited: string[] = [];
		for (const [key, chain] of chains) {
			const path = key.slice(key.indexOf(" ") + 1);
			const covering = prefixes.filter(
				(p) => path === p.prefix || path.startsWith(`${p.prefix}/`)
			);
			const staff = chain.staff || covering.some((p) => p.staff);
			const audited = chain.audited || covering.some((p) => p.audited);
			if (staff && !audited) {
				unaudited.push(key);
			}
		}
		expect(chains.size).toBeGreaterThan(100);
		expect(unaudited).toEqual([]);
	});
});
