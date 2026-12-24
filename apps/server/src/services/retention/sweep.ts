// The retention sweep: applies every rule (./rules) in the mode the switch
// gives (./switch). Before anything else every rule passes the guard (only
// allow-listed collections, never a protected one) and the floor (no cutoff
// younger than its period); "off" stops right there, without reading the
// database. "count" only reads. "delete" walks each rule's rows oldest first
// in batches, re-checks every row against the rule when deleting it (or, for
// a "close" rule, closing it), and stops at the per-run cap. Holds are read
// again before each rule. A rule that fails is logged with its name and does
// not stop the others; the run then ends with a RetentionRunError, so the job
// is reported as failed.
import { logEvent } from "../../lib/request-log";
import { type Holds, loadHolds } from "./holds";
import { dropProfileLastIp, type LastIpOutcome } from "./last-ip";
import { retentionCutoff } from "./periods";
import {
	assertRuleSafe,
	type Filter,
	type RemoveResult,
	type RetentionRule,
	type Row,
	type RuleAction,
	type RuleContext,
	ruleCollection,
	ruleName,
} from "./rule";
import { RETENTION_RULES } from "./rules";
import {
	pauseBetweenBatches,
	type RetentionLimits,
	type RetentionMode,
	retentionLimits,
} from "./switch";

export interface RuleOutcome {
	/** What the rule does to its rows: delete them, or close them (tickets). */
	action: RuleAction;
	/** "delete": the run reached its cap; older rows may remain for the next run. */
	capReached?: boolean;
	/** "delete", close rule: rows closed by this run. */
	closed?: number;
	collection: string;
	cutoff: string;
	/** "delete", delete rule: rows deleted by this run. */
	deleted?: number;
	/** Dependent rows deleted ("delete") or that would be ("count"). */
	dependents: Record<string, number>;
	/** "count": rows older than the cutoff that a hold (or an exemption) keeps. */
	held?: number;
	/** Rows older than the cutoff when the rule started, held ones included. */
	older: number;
	/** The rule's name (its collection, unless two rules share one). */
	rule: string;
	/** The job was stopped (timeout or shutdown) before the rule finished. */
	stopped?: boolean;
	/** "count", close rule: rows a deleting run would close (before its cap). */
	wouldClose?: number;
	/** "count", delete rule: rows a deleting run would remove (before its cap). */
	wouldDelete?: number;
}

export interface RetentionReport {
	collections: RuleOutcome[];
	holds: Omit<Holds, "names" | "steamIds" | "userIds"> & { players: number };
	lastIp: LastIpOutcome;
	mode: RetentionMode;
}

/** What a run with a failed step still did; a step that failed is missing. */
export interface PartialRetentionReport {
	collections: RuleOutcome[];
	holds: RetentionReport["holds"] | undefined;
	lastIp: LastIpOutcome | undefined;
	mode: RetentionMode;
}

export interface RetentionFailure {
	error: unknown;
	/** The rule's name, "profiles.lastIp" or "holds". */
	rule: string;
}

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/** Steps of a run failed. The others still ran: `report` is what they did. */
export class RetentionRunError extends Error {
	readonly failures: readonly RetentionFailure[];
	readonly report: PartialRetentionReport;
	constructor(
		failures: readonly RetentionFailure[],
		report: PartialRetentionReport
	) {
		const names = failures.map(({ rule }) => rule).join(", ");
		const reasons = failures.map(
			({ error, rule }) => `${rule}: ${messageOf(error)}`
		);
		super(
			`retention ${report.mode}: failed: ${names}. The rest of the run went on. ${reasons.join("; ")}`,
			{ cause: failures[0]?.error }
		);
		this.name = "RetentionRunError";
		this.failures = failures;
		this.report = report;
	}
}

export interface RetentionOptions {
	/** Per rule name, an older cutoff than the period gives (never younger). */
	cutoffs?: Readonly<Record<string, Date>>;
	limits?: Partial<RetentionLimits>;
	log?: (message: string, data?: Record<string, unknown>) => void;
	mode: RetentionMode;
	/** The rules to apply; the guard and the floor check them all the same. */
	rules?: readonly RetentionRule[];
	signal?: AbortSignal;
}

const addCounts = (
	into: Record<string, number>,
	more: Record<string, number> = {}
) => {
	for (const [key, value] of Object.entries(more)) {
		into[key] = (into[key] ?? 0) + value;
	}
};

/** Rows after `row` in the walk order (age field, then `_id`). */
function after(rule: RetentionRule, row: Row): Filter {
	if (rule.ageField === "_id") {
		return { _id: { $gt: row._id } };
	}
	const age = row[rule.ageField];
	return {
		$or: [
			{ [rule.ageField]: { $gt: age } },
			{ _id: { $gt: row._id }, [rule.ageField]: age },
		],
	};
}

/** The next batch of a rule's walk (exported for the query-plan test). */
export function batchCursor(
	rule: RetentionRule,
	filter: Filter,
	last: Row | undefined,
	limit: number
) {
	// The age field sorts first (key order is insertion order).
	const sort: Record<string, 1> =
		rule.ageField === "_id" ? { _id: 1 } : { [rule.ageField]: 1, _id: 1 };
	return rule.model.collection.find(
		last ? { $and: [filter, after(rule, last)] } : filter,
		{
			limit,
			projection: { [rule.ageField]: 1, ...rule.projection },
			sort,
		}
	);
}

const nextBatch = (
	rule: RetentionRule,
	filter: Filter,
	last: Row | undefined,
	limit: number
): Promise<Row[]> =>
	batchCursor(rule, filter, last, limit).toArray() as Promise<Row[]>;

async function deletable(rule: RetentionRule, rows: Row[], ctx: RuleContext) {
	const kept = rule.keep ? await rule.keep(rows, ctx) : new Set<string>();
	return rows.filter((r) => !kept.has(String(r._id))).map((r) => r._id);
}

const removeByDefault =
	(rule: RetentionRule) =>
	async (ids: Row["_id"][], filter: Filter): Promise<RemoveResult> => ({
		deleted: (
			await rule.model.collection.deleteMany({
				$and: [{ _id: { $in: ids } }, filter],
			})
		).deletedCount,
	});

async function countRule(
	rule: RetentionRule,
	ctx: RuleContext,
	filter: Filter,
	limits: RetentionLimits,
	signal?: AbortSignal
) {
	const dependents: Record<string, number> = {};
	if (!(rule.keep || rule.countDependents)) {
		const wouldDelete = await rule.model.collection.countDocuments(filter);
		return { dependents, wouldDelete };
	}
	let wouldDelete = 0;
	let last: Row | undefined;
	while (!signal?.aborted) {
		// biome-ignore lint/performance/noAwaitInLoops: keyset batches are sequential by nature
		const rows = await nextBatch(rule, filter, last, limits.batchSize);
		const ids = await deletable(rule, rows, ctx);
		wouldDelete += ids.length;
		if (rule.countDependents && ids.length > 0) {
			addCounts(dependents, await rule.countDependents(ids));
		}
		last = rows.at(-1);
		if (rows.length < limits.batchSize) {
			return { dependents, wouldDelete };
		}
	}
	return { dependents, stopped: true, wouldDelete };
}

async function deleteRule(
	rule: RetentionRule,
	ctx: RuleContext,
	filter: Filter,
	limits: RetentionLimits,
	signal?: AbortSignal
) {
	const remove = rule.remove ?? removeByDefault(rule);
	const dependents: Record<string, number> = {};
	let deleted = 0;
	let last: Row | undefined;
	for (;;) {
		const limit = Math.min(limits.batchSize, limits.maxPerRun - deleted);
		if (limit <= 0) {
			return { capReached: true, deleted, dependents };
		}
		if (signal?.aborted) {
			return { deleted, dependents, stopped: true };
		}
		// biome-ignore lint/performance/noAwaitInLoops: keyset batches are sequential by nature
		const rows = await nextBatch(rule, filter, last, limit);
		const ids = await deletable(rule, rows, ctx);
		if (ids.length > 0) {
			const result = await remove(ids, filter, ctx);
			deleted += result.deleted;
			addCounts(dependents, result.dependents);
		}
		last = rows.at(-1);
		if (rows.length < limit) {
			return { deleted, dependents };
		}
		await pauseBetweenBatches(limits.pauseMs);
	}
}

/** A run's tally under the rule's action: rows closed, or rows deleted. */
const done = (rule: RetentionRule, rows: number) =>
	rule.action === "close" ? { closed: rows } : { deleted: rows };

/** A count's tally under the rule's action. */
const would = (rule: RetentionRule, rows: number) =>
	rule.action === "close" ? { wouldClose: rows } : { wouldDelete: rows };

async function applyRule(
	rule: RetentionRule,
	cutoff: Date,
	options: RetentionOptions & { mode: "count" | "delete" },
	limits: RetentionLimits
): Promise<{ holds: Holds; outcome: RuleOutcome }> {
	const now = new Date();
	const holds = await loadHolds(now);
	const ctx: RuleContext = { cutoff, holds, now };
	const expired = rule.expired(cutoff);
	const filter: Filter = { $and: [expired, await rule.notHeld(ctx)] };
	const older = await rule.model.collection.countDocuments(expired);
	const base = {
		action: rule.action ?? "delete",
		collection: ruleCollection(rule),
		cutoff: cutoff.toISOString(),
		older,
		rule: ruleName(rule),
	};
	if (options.mode === "count") {
		const { wouldDelete: rows, ...counted } = await countRule(
			rule,
			ctx,
			filter,
			limits,
			options.signal
		);
		const outcome = { ...base, ...counted, ...would(rule, rows) };
		return { holds, outcome: { ...outcome, held: older - rows } };
	}
	const { deleted: rows, ...swept } = await deleteRule(
		rule,
		ctx,
		filter,
		limits,
		options.signal
	);
	return { holds, outcome: { ...base, ...swept, ...done(rule, rows) } };
}

/**
 * Run the sweep. Throws before touching the database when a rule deletes from
 * or writes to a collection off the allow-list or a protected one, or a cutoff
 * is younger than its period. After that every rule runs on its own: one that
 * fails is logged and the next one runs, and the run ends with a
 * RetentionRunError that names what failed.
 */
export async function runRetention(
	options: RetentionOptions
): Promise<RetentionReport | { mode: "off" }> {
	const rules = options.rules ?? RETENTION_RULES;
	const cutoffs = rules.map((rule) => {
		assertRuleSafe(rule);
		const name = ruleName(rule);
		return retentionCutoff(name, rule.days, options.cutoffs?.[name]);
	});
	const { mode } = options;
	if (mode === "off") {
		return { mode };
	}
	const limits = retentionLimits(options.limits);
	const collections: RuleOutcome[] = [];
	const failures: RetentionFailure[] = [];
	/** One step on its own: undefined when it failed, which is logged and kept. */
	const step = async <T>(
		name: string,
		run: () => Promise<T>
	): Promise<T | undefined> => {
		try {
			return await run();
		} catch (error) {
			failures.push({ error, rule: name });
			logEvent(
				"error",
				{ action: "retention.rule_failed", mode, rule: name },
				error
			);
			return undefined;
		}
	};
	let held: Holds | undefined;
	for (const [i, rule] of rules.entries()) {
		const cutoff = cutoffs[i] as Date;
		// biome-ignore lint/performance/noAwaitInLoops: one collection at a time keeps the load low
		const applied = await step(ruleName(rule), () =>
			applyRule(rule, cutoff, { ...options, mode }, limits)
		);
		if (applied) {
			const { outcome } = applied;
			held = applied.holds;
			collections.push(outcome);
			options.log?.(`retention ${mode} ${outcome.rule}`, { ...outcome });
		}
	}
	const lastIp = await step("profiles.lastIp", () =>
		dropProfileLastIp(mode, limits, options.signal)
	);
	if (lastIp) {
		options.log?.(`retention ${mode} profiles.lastIp`, { ...lastIp });
	}
	held ??= await step("holds", () => loadHolds(new Date()));
	const holds = held && {
		activeBans: held.activeBans,
		openTickets: held.openTickets,
		players: held.userIds.size,
	};
	if (failures.length > 0 || !(holds && lastIp)) {
		throw new RetentionRunError(failures, { collections, holds, lastIp, mode });
	}
	return { collections, holds, lastIp, mode };
}
