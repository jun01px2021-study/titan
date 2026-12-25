// The staff routes of this API with the role each one asks (#498), for
// /admin/staff/access. Read from the guards on the real routes, the way the
// API reference is (./openapi.ts), so the page has no list of its own.
import {
	accessRole,
	type FixedStaffActions,
	isStaffAccessRole,
	type SavedStaffAccess,
	STAFF_ACCESS,
	STAFF_ACCESS_KEYS,
	type StaffAccessKey,
	type StaffAccessView,
	type StaffAction,
} from "@hype/contracts/staff-access";
import type { Hono } from "hono";

import { collectOperations } from "./openapi";

interface StaffRoute extends StaffAction {
	area: string;
	feature?: StaffAccessKey;
}

// biome-ignore lint/suspicious/noExplicitAny: any Hono env
type AnyApp = Hono<any, any, any>;

const ACRONYMS = /\b(?:ip|tf2|xp)\b/g;

let source: AnyApp | null = null;
let routes: StaffRoute[] | null = null;

/** Called by `createApp` once all routes are mounted; they are read on use. */
export function listStaffRoutesOf(app: AnyApp): void {
	source = app;
	routes = null;
}

/** `/api/admin/trade-bans/:id` → "Trade bans", `/api/forum/staff` → "Forum". */
function areaOf(path: string): string {
	const [, , first = "", second = ""] = path.split("/");
	const name = (first === "admin" && second ? second : first)
		.replaceAll("-", " ")
		.replace(ACRONYMS, (word) => word.toUpperCase());
	return name.charAt(0).toUpperCase() + name.slice(1);
}

function readRoutes(app: AnyApp): StaffRoute[] {
	const found: StaffRoute[] = [];
	for (const [id, { auth, description }] of collectOperations(app, true)) {
		if (!(auth?.schemes.includes("session") && isStaffAccessRole(auth.role))) {
			continue;
		}
		found.push({
			area: areaOf(id.slice(id.indexOf(" ") + 1)),
			feature: auth.feature,
			id,
			role: auth.role,
			summary: description.summary ?? id,
		});
	}
	return found;
}

/** Every staff route once: under its feature, or with the fixed ones. */
export function staffAccessView(saved: SavedStaffAccess): StaffAccessView {
	if (!(routes || !source)) {
		routes = readRoutes(source);
	}
	const all = routes ?? [];
	const fixed = new Map<string, StaffAction[]>();
	for (const { area, feature, id, role, summary } of all) {
		if (feature) {
			continue;
		}
		const actions = fixed.get(area) ?? [];
		actions.push({ id, role, summary });
		fixed.set(area, actions);
	}
	return {
		features: STAFF_ACCESS_KEYS.map((key) => {
			const role = accessRole(key, saved);
			return {
				actions: all
					.filter((route) => route.feature === key)
					.map(({ id, summary }) => ({ id, role, summary })),
				default: STAFF_ACCESS[key].role,
				key,
				role,
			};
		}),
		fixed: [...fixed]
			.map(([area, actions]): FixedStaffActions => ({ actions, area }))
			.sort((a, b) => a.area.localeCompare(b.area)),
	};
}
