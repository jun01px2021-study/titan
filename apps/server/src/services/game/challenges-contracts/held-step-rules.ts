// One-off for titantf/titan#1773: the campaign tasks still on hold since
// 17 Dec (#776) get a rule that counts what their title says. Only rows on
// hold change, only their `filter`, and each old filter is copied first.
// Players' progress is never read or written here. Run by
// src/scripts/held-steps.ts, after the bonus marks (./held-bonus-marks.ts).
import {
	ChallengeModel,
	ChallengeSetModel,
	ContractTaskModel,
	LawModuleModel,
	mongoose,
} from "@hype/db";
import {
	type LawFilter,
	LawFilterSchema,
	readLegacyLaw,
} from "@hype/game-contract";

import { STEP_ON_HOLD } from "./game-fit";

/** Each filter this changes, as it was before (one copy per document). */
export const HELD_STEP_BACKUPS = "held_step_backups_1773";

/**
 * `first`: rules every running plugin can check. `second`: x1000 shotgun
 * damage and critical tank damage (the latter needs the plugin release that
 * says whether a tank hit was critical).
 */
export const HELD_STEP_GROUPS = ["first", "second"] as const;
export type HeldStepGroup = (typeof HELD_STEP_GROUPS)[number];

export interface HeldStepRule {
	filter: LawFilter;
	group: HeldStepGroup;
	/** The law code the task must have for this rule to be right. */
	module: string;
	/** Its rule is put right, but only while the pack is switched off. */
	packStaysOff?: true;
}

const contains = (pattern: string) => ({
	caseSensitive: false,
	match: "contains" as const,
	pattern,
});

const robot = (match: "contains" | "exact", value: string) => ({
	kind: "robot" as const,
	name: { caseSensitive: false, match, value },
	sameTeam: false,
	self: false,
});

const BOSS = "Giant Soldier Boss";
const EPISODE_1 = "mvm_ma_ep1_";
/**
 * Both "Eliminate" (Episode 1) and "Defeat" (contracts): the same boss. Their
 * law code is `kill_all`: his death counts for every player alive then.
 */
const BOSS_RULE: HeldStepRule = {
	filter: {
		gamemodes: { any: ["*machine attacks"] },
		maps: { any: [contains(EPISODE_1)] },
		self: { teams: ["red"] },
		target: robot("exact", BOSS),
		v: 1,
	},
	group: "first",
	module: "kill_all",
};

/** Every shotgun of the game. Not the Rescue Ranger, which fires bolts. */
const SHOTGUNS = [
	"tf_weapon_shotgun",
	"tf_weapon_shotgun_primary",
	"tf_weapon_shotgun_soldier",
	"tf_weapon_shotgun_pyro",
	"tf_weapon_shotgun_hwg",
	"tf_weapon_sentry_revenge",
];

/** The new rule of each held pack step, by its title. */
export const HELD_STEP_RULES: Readonly<Record<string, HeldStepRule>> = {
	"Damage Tanks with Crits": {
		filter: { crit: true, v: 1 },
		group: "second",
		module: "damage_tank",
	},
	"Deal Shotgun Damage in Orange x1000": {
		filter: {
			gamemodes: { any: ["*x1000"] },
			maps: { any: [contains("orange")] },
			self: { weaponClasses: { any: SHOTGUNS } },
			v: 1,
		},
		group: "second",
		module: "damage",
	},
	"Destroy Sentry Busters": {
		filter: {
			maps: { any: [contains("mvm_")] },
			target: { ...robot("contains", "Sentry Buster"), teams: ["blue"] },
			v: 1,
		},
		group: "first",
		module: "kill",
	},
	"Eliminate Black Box Soldiers": {
		filter: {
			maps: { any: [contains("mvm_yiresa_")] },
			self: { teams: ["red"] },
			target: robot("contains", "Black Box Soldier"),
			v: 1,
		},
		group: "first",
		module: "kill_all",
		packStaysOff: true,
	},
	[`Eliminate ${BOSS}`]: BOSS_RULE,
};

type Id = mongoose.Types.ObjectId;
type Extra = Record<string, unknown>;

interface Row {
	_id: Id;
	data?: Extra;
	description?: string;
	filter?: unknown;
	lawModuleId?: Id;
	legacyExtra?: Extra;
	name?: string;
	setId?: Id;
}

const str = (value: unknown): string =>
	value === null || value === undefined ? "" : String(value).trim();

/** The rule a contract task had before it was put on hold. */
function legacyRule(row: Row): LawFilter | null {
	const data = row.data ?? {};
	const x = row.legacyExtra ?? {};
	const read = readLegacyLaw(
		str(data.parameters ?? x.law_parameters),
		str(data.map ?? x.law_map),
		str(data.gamemode ?? x.law_gamemode)
	);
	return read.ok ? read.filter : null;
}

/**
 * The rule of a held contract task: the boss task by the robot and the
 * Episode 1 maps its old rule names, and a task whose id staff gave (`also`)
 * its own old rule, when that one is for Machine Attacks. null: not on the
 * list, it stays on hold.
 */
export function contractTaskRule(
	old: LawFilter | null,
	module: string,
	also: boolean
): HeldStepRule | null {
	const maps = old?.maps?.any ?? [];
	const onEpisode1 =
		maps.length > 0 && maps.every((map) => map.pattern.includes(EPISODE_1));
	if (old?.target?.name?.value === BOSS && onEpisode1) {
		return BOSS_RULE;
	}
	const modes = old?.gamemodes?.any ?? [];
	const onMachineAttacks =
		modes.length > 0 &&
		modes.every((mode) => mode.toLowerCase().includes("machine attacks"));
	return also && old && onMachineAttacks
		? { filter: old, group: "first", module }
		: null;
}

export interface HeldStepChange {
	coll: "challenges" | "contract_tasks";
	filter: LawFilter;
	group: HeldStepGroup;
	id: string;
	old: unknown;
	title: string;
}

export interface HeldStepReport {
	/** Writes skipped because the filter changed after it was read. */
	changedMeanwhile: number;
	changes: HeldStepChange[];
	/** Held rows left on hold, with why and the rule they had. */
	kept: {
		id: string;
		oldRule?: LawFilter | null;
		title: string;
		why: string;
	}[];
	written: number;
}

const PROJECTION = {
	data: 1,
	description: 1,
	filter: 1,
	lawModuleId: 1,
	legacyExtra: 1,
	name: 1,
	setId: 1,
};

const readHeld = (coll: typeof ChallengeModel.collection) =>
	coll.find<Row>(STEP_ON_HOLD, { projection: PROJECTION }).toArray();

/** Copies the old filter, then writes the new one; false when it changed meanwhile. */
async function writeChange(change: HeldStepChange, id: Id): Promise<boolean> {
	await mongoose.connection
		.collection(HELD_STEP_BACKUPS)
		.updateOne(
			{ coll: change.coll, docId: id },
			{ $setOnInsert: { at: new Date(), filter: change.old } },
			{ upsert: true }
		);
	const model =
		change.coll === "challenges" ? ChallengeModel : ContractTaskModel;
	// Challenges keep their `updatedAt`, as in the 17 Dec fix.
	const set =
		change.coll === "challenges"
			? { filter: change.filter }
			: { filter: change.filter, updatedAt: new Date() };
	const { collection } = model as typeof ChallengeModel;
	const done = await collection.updateOne(
		{ _id: id, filter: change.old },
		{ $set: set }
	);
	return done.modifiedCount === 1;
}

/** Why a rule can't be given to this row, null when it can. */
function refusal(
	rule: HeldStepRule | null | undefined,
	module: string,
	packOn: boolean
): string | null {
	if (!rule) {
		return "not on the list";
	}
	if (rule.module !== module) {
		return `its law code is "${module}", the rule is for "${rule.module}"`;
	}
	if (rule.packStaysOff && packOn) {
		return "its pack is switched on";
	}
	return LawFilterSchema.safeParse(rule.filter).success
		? null
		: "its rule fails the filter schema";
}

/**
 * What would change, or with `apply` changes that group. Safe to run again: a
 * row that is no longer on hold is not looked at. `also`: ids of contract
 * tasks whose old rule staff checked against the title.
 */
export async function updateHeldSteps(
	apply: HeldStepGroup | null,
	also: readonly string[] = []
): Promise<HeldStepReport> {
	const steps = await readHeld(ChallengeModel.collection);
	const tasks = await readHeld(
		ContractTaskModel.collection as unknown as typeof ChallengeModel.collection
	);
	const [modules, packs] = await Promise.all([
		LawModuleModel.find({}, { code: 1 }).lean(),
		ChallengeSetModel.find(
			{ _id: { $in: steps.flatMap((row) => row.setId ?? []) } },
			{ enabled: 1 }
		).lean(),
	]);
	const codeOf = new Map(modules.map((m) => [String(m._id), m.code]));
	const on = new Set(packs.filter((p) => p.enabled).map((p) => String(p._id)));
	const report: HeldStepReport = {
		changedMeanwhile: 0,
		changes: [],
		kept: [],
		written: 0,
	};
	const plan = async (
		coll: HeldStepChange["coll"],
		row: Row,
		rule: HeldStepRule | null | undefined,
		oldRule?: LawFilter | null
	) => {
		const id = String(row._id);
		const title = str(row.name ?? row.description);
		const module = codeOf.get(String(row.lawModuleId)) ?? "";
		const why = refusal(rule, module, on.has(String(row.setId)));
		if (why || !rule) {
			report.kept.push({ id, oldRule, title, why: why ?? "" });
			return;
		}
		const { filter, group } = rule;
		const change = { coll, filter, group, id, old: row.filter, title };
		report.changes.push(change);
		if (apply !== group) {
			return;
		}
		if (await writeChange(change, row._id)) {
			report.written += 1;
		} else {
			report.changedMeanwhile += 1;
		}
	};
	for (const row of steps) {
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, one row at a time
		await plan("challenges", row, HELD_STEP_RULES[str(row.name)]);
	}
	for (const row of tasks) {
		const old = legacyRule(row);
		const module = codeOf.get(String(row.lawModuleId)) ?? "";
		const listed = also.includes(String(row._id));
		// biome-ignore lint/performance/noAwaitInLoops: a one-off, one row at a time
		await plan(
			"contract_tasks",
			row,
			contractTaskRule(old, module, listed),
			old
		);
	}
	return report;
}
