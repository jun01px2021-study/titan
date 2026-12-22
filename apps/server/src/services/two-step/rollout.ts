// The switch of staff two-step sign-in and the way back in for a lost device,
// the owner's too. Only scripts/two-step.ts calls this, on the server: no
// route writes the policy.
import { hasRole, highestRole, type Role } from "@hype/auth";
import {
	TWO_STEP_NOTICE_DAYS,
	TWO_STEP_SETUP_DAYS,
} from "@hype/contracts/two-step";
import {
	RoleGrantModel,
	TWO_STEP_POLICY_ID,
	TwoStepPolicyModel,
	UserModel,
} from "@hype/db";

import { logStaffAction } from "../admin/logs";
import { notify } from "../core/notifications";
import { isGrantActive, roleFromFlags } from "../core/roles";
import { forgetStaffPolicy } from "./policy";
import { resetTwoStep, withTwoStep } from "./store";

const DAY_MS = 86_400_000;
const STAFF_ROLE = /mod|admin|root/;
const STEAM_ID = /^\d{17}$/;

/** Who the staff log names for a change made on the server. */
const SERVER = { id: null, name: "Server script" } as const;

export interface StaffAccount {
	hasTwoStep: boolean;
	id: string;
	name: string;
	role: Role;
	steamId: string | null;
}

/** Every signed-up staff account, with whether it has a second step. */
export async function staffAccounts(): Promise<StaffAccount[]> {
	const users = await UserModel.find({ role: STAFF_ROLE })
		.select({ name: 1, role: 1, steamId: 1 })
		.lean<
			{
				_id: unknown;
				name?: string;
				role?: string;
				steamId?: string | null;
			}[]
		>();
	const staff = users.filter((user) => hasRole(user.role, "mod"));
	const secured = await withTwoStep(staff.map((user) => String(user._id)));
	return staff.map((user) => ({
		hasTwoStep: secured.has(String(user._id)),
		id: String(user._id),
		name: user.name ?? "",
		role: highestRole(user.role),
		steamId: user.steamId ?? null,
	}));
}

/** SteamIDs with a staff grant, signed up or not. */
async function grantedSteamIds(now: Date): Promise<string[]> {
	const grants = await RoleGrantModel.find({})
		.select({ expiresAt: 1, flags: 1, steamId: 1 })
		.lean<{ expiresAt?: Date | null; flags: string; steamId: string }[]>();
	return grants
		.filter(
			(grant) =>
				isGrantActive(grant, now) && roleFromFlags(grant.flags) !== "user"
		)
		.map((grant) => grant.steamId);
}

export interface RolloutStatus {
	enforceAt: Date | null;
	noticeFor: number;
	/** Owners whose role ends by itself on a date. */
	ownersEnding: number;
	staff: StaffAccount[];
}

/** How many of these owners lose the role on a date: nobody may be left. */
async function countOwnersEnding(staff: StaffAccount[]): Promise<number> {
	const steamIds = staff.flatMap((person) =>
		person.role === "root" && person.steamId ? [person.steamId] : []
	);
	const grants = await RoleGrantModel.find({
		expiresAt: { $ne: null },
		steamId: { $in: steamIds },
	})
		.select({ flags: 1 })
		.lean<{ flags: string }[]>();
	return grants.filter((grant) => roleFromFlags(grant.flags) === "root").length;
}

export async function rolloutStatus(): Promise<RolloutStatus> {
	const [policy, staff] = await Promise.all([
		TwoStepPolicyModel.findById(TWO_STEP_POLICY_ID).lean<{
			enforceAt: Date;
			noticeSteamIds: string[];
		}>(),
		staffAccounts(),
	]);
	return {
		enforceAt: policy?.enforceAt ?? null,
		noticeFor: policy?.noticeSteamIds.length ?? 0,
		ownersEnding: await countOwnersEnding(staff),
		staff,
	};
}

/**
 * Start the notice: today's staff keep their tools for `days` more, anyone
 * who joins later sets up first. Refused while the rule is on already, so a
 * second run cannot hand out more time.
 */
export async function startNotice({
	days = TWO_STEP_NOTICE_DAYS,
	now = new Date(),
}: {
	days?: number;
	now?: Date;
} = {}): Promise<{ enforceAt: Date; told: number }> {
	if (await TwoStepPolicyModel.exists({ _id: TWO_STEP_POLICY_ID })) {
		throw new Error("The rule is on already; see the status");
	}
	const [staff, granted] = await Promise.all([
		staffAccounts(),
		grantedSteamIds(now),
	]);
	const enforceAt = new Date(now.getTime() + days * DAY_MS);
	await TwoStepPolicyModel.create({
		_id: TWO_STEP_POLICY_ID,
		enforceAt,
		noticeSteamIds: [
			...new Set([...staff.flatMap((s) => s.steamId || []), ...granted]),
		],
		startedAt: now,
	});
	forgetStaffPolicy();
	await logStaffAction(
		SERVER,
		`started the two-step sign-in notice for staff (needed from ${enforceAt.toISOString()})`
	);
	const missing = staff.filter((s) => !s.hasTwoStep);
	for (const person of missing) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful of people
		await notify({
			href: "/settings/security",
			message: `Staff accounts need two-step sign-in. Add an authenticator app or a passkey in the next ${days} days. After that staff tools close for you, and an owner has to allow the setup.`,
			recipientId: person.id,
			title: "Set up two-step sign-in",
			type: "security.two_step",
		});
	}
	return { enforceAt, told: missing.length };
}

/** Move the moment staff tools close for whoever has no second step. */
export async function setEnforceAt(enforceAt: Date): Promise<void> {
	const result = await TwoStepPolicyModel.updateOne(
		{ _id: TWO_STEP_POLICY_ID },
		{ $set: { enforceAt } }
	);
	if (result.matchedCount !== 1) {
		throw new Error("The rule is not on; start the notice first");
	}
	forgetStaffPolicy();
	await logStaffAction(
		SERVER,
		`set two-step sign-in for staff to be needed from ${enforceAt.toISOString()}`
	);
}

/** Switch the rule off for everyone; what people set up stays. */
export async function switchOff(): Promise<boolean> {
	const result = await TwoStepPolicyModel.deleteOne({
		_id: TWO_STEP_POLICY_ID,
	});
	forgetStaffPolicy();
	if (result.deletedCount === 1) {
		await logStaffAction(
			SERVER,
			"switched two-step sign-in for staff off for everyone"
		);
	}
	return result.deletedCount === 1;
}

/** The account a reset is for, looked up by SteamID64. */
export async function findStaff(steamId: string): Promise<StaffAccount> {
	if (!STEAM_ID.test(steamId)) {
		throw new Error("Give a SteamID64 (17 digits)");
	}
	const person = (await staffAccounts()).find((s) => s.steamId === steamId);
	if (!person) {
		throw new Error("No staff account has this SteamID");
	}
	return person;
}

/**
 * Lost device, or out of time to set up: works for every staff account, the
 * only owner too.
 */
export async function resetOnServer(
	steamId: string,
	reason: string
): Promise<{ sessions: number }> {
	const person = await findStaff(steamId);
	await logStaffAction(
		SERVER,
		`reset the two-step sign-in of ${person.name} (${steamId}) on the server (${reason})`
	);
	const result = await resetTwoStep(person.id);
	await notify({
		href: "/settings/security",
		message: `Your two-step sign-in was reset on the server and you were signed out everywhere. Set it up again in the next ${TWO_STEP_SETUP_DAYS} days to use staff tools.`,
		recipientId: person.id,
		title: "Two-step sign-in reset",
		type: "security.two_step",
	});
	return result;
}
