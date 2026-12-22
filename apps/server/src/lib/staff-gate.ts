// The staff door (#484): two-step sign-in on every staff route.
// - The session middleware asks `staffGateFor` once per staff request and,
//   while the gate is closed, treats the account as a player. So every staff
//   route, every `hasRole` check in a handler and the live stream are closed
//   by the same switch.
// - `requireRole` calls `closedGateError` to say why (set it up, or confirm
//   it's you) and `confirmCritical` before a critical action
//   (lib/critical-actions.ts).
// - Automated jobs come in with their own key (JOBS_SECRET, game server
//   tokens) and never reach this: it is about people's sessions only.
import { createHash } from "node:crypto";
import { hasRole, type Role } from "@hype/auth";
import {
	type ConfirmReason,
	TWO_STEP_CONFIRM_CODE,
	TWO_STEP_OWNER_CODE,
	TWO_STEP_QUIET_MINUTES,
	TWO_STEP_SETUP_CODE,
} from "@hype/contracts/two-step";
import type { Context, MiddlewareHandler } from "hono";

import { gateClosed, type StaffGate } from "../services/two-step/policy";
import { takeOnce } from "../services/two-step/proofs";
import { actionClassOf } from "./critical-actions";
import { forbidden, HttpError, unauthorized } from "./errors";
import type { AppEnv } from "./http";
import { routePattern } from "./request-context";
import { tagRoute } from "./route-meta";
import { markStaffAudited, staffAuditTrail } from "./staff-audit";

export const setupRequired = () =>
	new HttpError(
		403,
		TWO_STEP_SETUP_CODE,
		"Set up two-step sign-in in your security settings to use staff tools."
	);

/** The first method of an account whose time to add one is over. */
export const ownerNeeded = () =>
	new HttpError(
		403,
		TWO_STEP_OWNER_CODE,
		"The time to set up two-step sign-in is over. Ask an owner to allow it on the Team page."
	);

export const confirmRequired = (
	gate: Pick<StaffGate, "methods">,
	reason: ConfirmReason,
	action: string | null = null
) =>
	new HttpError(
		403,
		TWO_STEP_CONFIRM_CODE,
		"Confirm it's you with your second step to continue.",
		{ action, methods: gate.methods, reason }
	);

/** Why a closed gate refused a route for `min`, or null when it did not. */
export function closedGateError(
	gate: StaffGate | null,
	min: Role
): HttpError | null {
	if (!(gate && gateClosed(gate) && hasRole(gate.role, min))) {
		return null;
	}
	return gate.state === "setup"
		? setupRequired()
		: confirmRequired(gate, "session");
}

/** The last check on this session is still inside the quiet time. */
export const recentlyConfirmed = (
	gate: Pick<StaffGate, "confirmedAt">,
	now = Date.now()
): boolean =>
	gate.confirmedAt !== null &&
	now - gate.confirmedAt.getTime() < TWO_STEP_QUIET_MINUTES * 60_000;

async function bodyOf(c: Context): Promise<Uint8Array> {
	if (c.req.raw.bodyUsed) {
		// Hono keeps the copy of whoever read it first.
		return new Uint8Array(await c.req.arrayBuffer());
	}
	// Clone so the route can still read the body.
	return c.req.raw.body
		? new Uint8Array(await c.req.raw.clone().arrayBuffer())
		: new Uint8Array();
}

/**
 * One action on one target, as the confirmation names it. The body is part of
 * it (as a hash): a check for one role does not open another role.
 */
export async function actionOf(c: Context): Promise<string> {
	const action = `${c.req.method} ${c.req.path}`;
	const body = await bodyOf(c);
	if (body.length === 0) {
		return action;
	}
	const hash = createHash("sha256").update(body).digest("base64url");
	return `${action} #${hash.slice(0, 22)}`;
}

/** Ask every time: only a check made for exactly this request opens it. */
export async function confirmAlways(
	c: Context<AppEnv>,
	gate: StaffGate
): Promise<void> {
	const session = c.get("session");
	const action = await actionOf(c);
	if (!(session && (await takeOnce(session.id, action)))) {
		throw confirmRequired(gate, "always", action);
	}
}

/**
 * Before a staff route runs: 403 TWO_STEP_REQUIRED when its action needs a
 * check. Once per request, however many `requireRole` layers the route has
 * (a one-time pass is used up by the first).
 */
export async function confirmCritical(c: Context<AppEnv>): Promise<void> {
	const gate = c.get("staffGate");
	// Not switched on, or a staff member still in the notice time: they have
	// nothing to confirm with yet.
	if (!gate?.enforceAt || c.get("staffConfirmed") || gate.state === "notice") {
		return;
	}
	const kind = actionClassOf(c.req.method, routePattern(c));
	if (kind === "always") {
		await confirmAlways(c, gate);
	} else if (kind === "critical" && !recentlyConfirmed(gate)) {
		throw confirmRequired(gate, "critical");
	}
	c.set("staffConfirmed", true);
}

/**
 * For one choice of a routine route that is critical by itself (deleting
 * tickets in bulk): asks like a critical action, quiet for 30 minutes.
 */
export function confirmQuiet(c: Context<AppEnv>): void {
	const gate = c.get("staffGate");
	if (gate?.enforceAt && gate.state !== "notice" && !recentlyConfirmed(gate)) {
		throw confirmRequired(gate, "critical");
	}
}

/**
 * Staff accounts only, open while the gate is closed: the second step itself
 * (routes/core/two-step.ts).
 */
export const requireStaffAccount: MiddlewareHandler<AppEnv> = markStaffAudited(
	tagRoute<MiddlewareHandler<AppEnv>>(
		async (c, next) => {
			if (!c.get("user")) {
				throw unauthorized();
			}
			if (!c.get("staffGate")) {
				throw forbidden("Two-step sign-in is for staff accounts");
			}
			await staffAuditTrail(c, next);
		},
		{ kind: "auth", role: "mod" }
	)
);

/**
 * For a player route that staff may only use after a check made for it
 * (changing the sign-in email). Players pass.
 */
export const staffConfirmAlways: MiddlewareHandler<AppEnv> = async (
	c,
	next
) => {
	const gate = c.get("staffGate");
	if (gate?.enforceAt && gate.state !== "notice") {
		if (gate.state === "setup") {
			throw setupRequired();
		}
		await confirmAlways(c, gate);
	}
	await next();
};
