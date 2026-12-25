// The Discord roles of the Maniac titles (#779), made by the bot itself. The
// API names the roles that are missing, the presence service makes them
// (apps/discord-bot/src/maniac-roles.ts) and reports their ids, which are
// kept here (DiscordManiacRole). A role is asked for once somebody who may
// have it holds the title, so there is no role without a member.
//
// Only while the Maniac titles are switched on and DISCORD_ROLE_RULES is set.
// A title with its own rule there ("maniac:orange=<role id>") uses that role
// and gets none from the bot. A role staff deleted in Discord is not made
// again. With the titles switched off again nothing new is made; the roles
// already made still follow the titles, which nobody gains or loses then.
import {
	MANIAC_COLOR,
	MANIAC_TITLES,
	type ManiacTitle,
	maniacTitle,
} from "@hype/contracts/maniac-titles";
import {
	DiscordManiacRoleModel,
	type mongoose,
	TitleGrantModel,
} from "@hype/db";

import { maniacSettings } from "../titles/maniac-settings";
import { sharingPlayers } from "../titles/maniac-sharing";
import type { RoleRules } from "./community-settings";
import { checkRolesOfUserNow } from "./role-nudge";

/** Roles one call asks for; the bot asks once a minute. */
const MAKE_BATCH = 5;
/** How often the bot looks whether a role it made is still there. */
const CHECK_AGAIN_MS = 24 * 60 * 60_000;

export interface ManiacRoleWork {
	/** Roles the bot made: are they still there? */
	check: { roleId: string; title: string }[];
	/** Roles to make. */
	make: {
		color: number;
		name: string;
		/** When it was first asked for (ms): a role of ours is not older. */
		since: number;
		title: string;
	}[];
}

export interface ManiacRoleReport {
	roleId: string;
	state: "gone" | "kept" | "made";
	title: string;
}

interface Row {
	checkedAt?: Date | null;
	createdAt: Date;
	goneAt?: Date | null;
	roleId?: string | null;
	title: string;
}

/** The roles in use: made, still there, and no rule names another one. */
const inUse = (rows: readonly Row[], rules: RoleRules) =>
	rows.flatMap(({ checkedAt, goneAt, roleId, title }) =>
		roleId && !goneAt && !rules.maniac.some((rule) => rule.title === title)
			? [{ checkedAt, roleId, title }]
			: []
	);

const madeRoles = () => DiscordManiacRoleModel.find().lean<Row[]>();

/** The role rules with the roles the bot made itself. */
export async function withManiacRoles(rules: RoleRules): Promise<RoleRules> {
	const made = inUse(await madeRoles(), rules).map(({ roleId, title }) => ({
		role: roleId,
		title,
	}));
	return { ...rules, maniac: [...rules.maniac, ...made] };
}

/** Who holds each of `titles` and may have its role, by title key. */
async function holdersOf(
	titles: readonly ManiacTitle[],
	now: Date
): Promise<Map<string, string[]>> {
	const grants = await TitleGrantModel.find(
		{
			key: { $in: titles.map((title) => title.key) },
			removedAt: { $type: "null" },
		},
		{ key: 1, userId: 1 }
	).lean<{ key: string; userId: mongoose.Types.ObjectId }[]>();
	const sharing = await sharingPlayers(
		grants.map((grant) => grant.userId),
		now
	);
	const holders = new Map<string, string[]>();
	for (const grant of grants) {
		const user = String(grant.userId);
		if (sharing.has(user)) {
			holders.set(grant.key, [...(holders.get(grant.key) ?? []), user]);
		}
	}
	return holders;
}

/** Writes down that the role is asked for, before the bot makes it. */
async function firstAsked(title: string): Promise<number> {
	const row = await DiscordManiacRoleModel.findOneAndUpdate(
		{ title },
		{ $setOnInsert: { title } },
		{ returnDocument: "after", upsert: true }
	).lean<Row>();
	return row ? new Date(row.createdAt).getTime() : Date.now();
}

/** What the bot has to do about its Maniac roles now; null for nothing. */
export async function maniacRoleWork(
	rules: RoleRules,
	now = new Date()
): Promise<ManiacRoleWork | null> {
	const { settings } = await maniacSettings();
	if (!settings.enabled) {
		return null;
	}
	const rows = await madeRoles();
	const check = inUse(rows, rules)
		.filter(
			(row) => now.getTime() - (row.checkedAt?.getTime() ?? 0) >= CHECK_AGAIN_MS
		)
		.map(({ roleId, title }) => ({ roleId, title }));
	const settled = new Set([
		...rules.maniac.map((rule) => rule.title),
		...rows.filter((row) => row.roleId).map((row) => row.title),
	]);
	const missing = MANIAC_TITLES.filter((title) => !settled.has(title.id));
	const holders = await holdersOf(missing, now);
	const make = await Promise.all(
		missing
			.filter((title) => holders.has(title.key))
			.slice(0, MAKE_BATCH)
			.map(async (title) => ({
				color: Number.parseInt(MANIAC_COLOR, 16),
				name: title.name,
				since: await firstAsked(title.id),
				title: title.id,
			}))
	);
	return check.length + make.length > 0 ? { check, make } : null;
}

/**
 * The bot's report on one role. An id is only taken for a role that was asked
 * for and has none yet; after that it never changes. The holders of a new role
 * are looked at on the bot's next round.
 */
export async function recordManiacRole(
	{ roleId, state, title: id }: ManiacRoleReport,
	now = new Date()
): Promise<void> {
	if (state !== "made") {
		await DiscordManiacRoleModel.updateOne(
			{ roleId, title: id },
			{ $set: state === "gone" ? { goneAt: now } : { checkedAt: now } }
		);
		return;
	}
	const { modifiedCount } = await DiscordManiacRoleModel.updateOne(
		{ roleId: { $exists: false }, title: id },
		{ $set: { checkedAt: now, roleId } }
	);
	const title = maniacTitle(id);
	if (modifiedCount === 0 || !title) {
		return;
	}
	const holders = await holdersOf([title], now);
	await Promise.all(
		(holders.get(title.key) ?? []).map((userId) => checkRolesOfUserNow(userId))
	);
}
