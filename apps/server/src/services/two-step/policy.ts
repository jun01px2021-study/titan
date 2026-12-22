// Whether the rule is on, and where one staff session stands. The policy row
// is written by scripts/two-step.ts only. A database error is never read as
// "not switched on": it fails the request.
import { hasRole, highestRole, type Role } from "@hype/auth";
import type { ConfirmMethod, StaffGateState } from "@hype/contracts/two-step";
import { TWO_STEP_POLICY_ID, TwoStepPolicyModel } from "@hype/db";

import { loadProof } from "./proofs";
import { confirmMethodsOf, hasMethod, loadTwoStep, setupIsOpen } from "./store";

export interface StaffPolicy {
	enforceAt: Date;
	/** Staff when the notice went out; anyone later has no notice time. */
	noticeSteamIds: ReadonlySet<string>;
}

/** A change by the script reaches every API process within this time. */
const CACHE_MS = 30_000;
let cached: { at: number; policy: StaffPolicy | null } | null = null;

/** Read the policy again on the next request (tests and the script). */
export function forgetStaffPolicy(): void {
	cached = null;
}

export async function staffPolicy(): Promise<StaffPolicy | null> {
	if (cached && Date.now() - cached.at < CACHE_MS) {
		return cached.policy;
	}
	const row = await TwoStepPolicyModel.findById(TWO_STEP_POLICY_ID).lean<{
		enforceAt: Date;
		noticeSteamIds: string[];
	}>();
	const policy = row
		? {
				enforceAt: row.enforceAt,
				noticeSteamIds: new Set(row.noticeSteamIds),
			}
		: null;
	cached = { at: Date.now(), policy };
	return policy;
}

/** Where a staff session stands; null for players. */
export interface StaffGate {
	/** Last check on this session, null without one. */
	confirmedAt: Date | null;
	/** Null while the rule is not switched on: nothing is asked. */
	enforceAt: Date | null;
	methods: ConfirmMethod[];
	/** In `setup` with the time to add a first method over: an owner allows it. */
	needsOwner: boolean;
	/** The real role; `user.role` is "user" while the gate is closed. */
	role: Role;
	state: StaffGateState;
}

/** Admin pages and routes are closed in these states. */
export const gateClosed = (gate: StaffGate): boolean =>
	gate.state === "confirm" || gate.state === "setup";

interface GateUser {
	id: string;
	role?: string | null;
	steamId?: string | null;
}

function stateWithoutMethod(
	policy: StaffPolicy,
	user: GateUser,
	wasReset: boolean,
	now: Date
): StaffGateState {
	const hasNotice =
		now < policy.enforceAt &&
		!wasReset &&
		policy.noticeSteamIds.has(user.steamId ?? "");
	return hasNotice ? "notice" : "setup";
}

export async function staffGateFor(
	user: GateUser,
	sessionId: string,
	now = new Date()
): Promise<StaffGate | null> {
	if (!hasRole(user.role, "mod")) {
		return null;
	}
	const role = highestRole(user.role);
	const policy = await staffPolicy();
	if (!policy) {
		return {
			confirmedAt: null,
			enforceAt: null,
			methods: [],
			needsOwner: false,
			role,
			state: "ok",
		};
	}
	const [row, proof] = await Promise.all([
		loadTwoStep(user.id),
		loadProof(sessionId, user.id, now),
	]);
	const base = {
		confirmedAt: proof?.confirmedAt ?? null,
		enforceAt: policy.enforceAt,
		methods: confirmMethodsOf(row),
		needsOwner: false,
		role,
	};
	if (hasMethod(row)) {
		return { ...base, state: proof ? "ok" : "confirm" };
	}
	const state = stateWithoutMethod(policy, user, Boolean(row?.resetAt), now);
	return {
		...base,
		needsOwner: state === "setup" && !setupIsOpen(row, now),
		state,
	};
}
