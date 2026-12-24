// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: a probe harness whose phases (setup, gameplay loop, verification) read top to bottom
// biome-ignore-all lint/performance/useTopLevelRegex: report/parse helpers run once per run
// biome-ignore-all lint/suspicious/noUnnecessaryConditions: mismatch tallies are created lazily per area
// The end check: the database must match the ground truth exactly.
import {
	db,
	ECONOMY_XP_BASE,
	mongoose,
	type Oid,
	QUESTS,
	TIME_RATES,
} from "./env";
import { boxes } from "./fleet";
import {
	CHALLENGE_GOAL,
	CHALLENGE_REWARD_DOLLARS,
	COMMUNITY,
	CONTRACT_DAMAGE,
	CONTRACT_KILLS,
	CONTRACT_REWARD_DOLLARS,
	log,
	QUEST_GOAL,
	SCENARIO,
	SEED_CREDITS_CENTS,
	SHOP_PRICE_CENTS,
} from "./options";
import { players } from "./players";
import { worldRef } from "./world";

/* --------------------------------- verification ----------------------------- */

export interface Verdict {
	byReason: Record<string, number>;
	checks: number;
	failures: string[];
	gameEvents: Record<string, unknown>;
	mismatch: Record<string, number>;
}

export async function verify(leftRows: number): Promise<Verdict> {
	const failures: string[] = [];
	const mismatch: Record<string, number> = {};
	let checks = 0;
	const eq = (
		label: string,
		cat: string,
		actual: unknown,
		expected: unknown
	) => {
		checks += 1;
		if (actual !== expected) {
			mismatch[cat] = (mismatch[cat] ?? 0) + 1;
			failures.push(
				`${label}: expected ${String(expected)}, got ${String(actual)}`
			);
		}
	};
	eq("outbox rows left after drain", "outbox", leftRows, 0);
	const {
		CommunityChallengeContributionModel,
		CommunityChallengeWeekModel,
		ContractRunModel,
		ContractTaskModel,
		GameCommunityDeltaModel,
		GameEventModel,
		InventoryItemModel,
		LedgerEntryModel,
		PlayerQuestModel,
		ProfileModel,
		ServerPlaytimeModel,
		ShopPurchaseModel,
		UserChallengeModel,
	} = db;

	// Per install: one GameEvent per event that was ever sent.
	for (const b of boxes) {
		// biome-ignore lint/performance/noAwaitInLoops: per box
		const stored = await GameEventModel.countDocuments({
			installId: b.installId,
		});
		const sent = b.nextSeq - 1 - b.stats.expiredLocally;
		eq(`${b.name} GameEvent rows == events sent`, "events", stored, sent);
	}
	const byStatus = await GameEventModel.aggregate([
		{
			$group: {
				_id: { code: "$code", status: "$status", type: "$type" },
				n: { $sum: 1 },
			},
		},
	]);
	const clamped = await GameEventModel.countDocuments({ clamped: true });
	eq("clamped counter events", "clamp", clamped, 0);
	const gapSkipped = await GameEventModel.countDocuments({ gapSkipped: true });
	const durations = await GameEventModel.aggregate([
		{ $match: { status: "applied" } },
		{
			$group: {
				_id: "$type",
				avg: { $avg: "$durationMs" },
				max: { $max: "$durationMs" },
				n: { $sum: 1 },
			},
		},
	]);

	const week = await CommunityChallengeWeekModel.findById(
		worldRef.weekId
	).lean();
	// Week progress is folded after commit (community-fold.ts); deltas a fold
	// had not reached yet still count (the server section adds them too).
	const [pendingRow] = await GameCommunityDeltaModel.aggregate<{
		n: number;
		points: number;
	}>([
		{ $match: { weekId: new mongoose.Types.ObjectId(worldRef.weekId) } },
		{ $group: { _id: null, n: { $sum: 1 }, points: { $sum: "$delta" } } },
	]);
	if (pendingRow?.n) {
		log(
			`community: ${pendingRow.n} delta rows not folded yet (${pendingRow.points} points)`
		);
	}
	eq(
		"community week progress == sum of all damage",
		"community",
		(week?.progress ?? 0) + (pendingRow?.points ?? 0),
		COMMUNITY ? players.reduce((a, p) => a + p.damage, 0) : 0
	);
	for (const b of boxes) {
		// game-seqfloor-raise-on-equal: seqFloor == the last used seq is the steady state.
		eq(`${b.name} seq floor raises`, "seqfloor", b.stats.seqRaises, 0);
		if (SCENARIO === "none") {
			// soak-batch-request-unbounded / community livelock: with no faults every
			// request is answered inside the plugin's 10 s timeout.
			eq(
				`${b.name} request timeouts (no faults)`,
				"timeouts",
				b.stats.timeouts,
				0
			);
		}
	}

	const byReason: Record<string, number> = {};
	for (const p of players) {
		const tag = p.name;
		// biome-ignore lint/performance/noAwaitInLoops: per player checks
		const profile = await ProfileModel.findOne({ steamId: p.steamId }).lean<{
			credits?: number;
			gems?: number;
			luckycoins?: number;
			score?: number;
			stats?: Record<string, number>;
			userId: Oid;
		}>();
		if (!profile) {
			failures.push(`${tag}: profile missing`);
			continue;
		}
		eq(`${tag} stats.kills`, "stats", profile.stats?.kills ?? 0, p.kills);
		eq(`${tag} stats.deaths`, "stats", profile.stats?.deaths ?? 0, p.deaths);
		const questDone = p.questDamage >= QUEST_GOAL;
		eq(
			`${tag} stats.questsCompleted`,
			"quest",
			profile.stats?.questsCompleted ?? 0,
			questDone ? 1 : 0
		);
		const pq = await PlayerQuestModel.findById(p.questId).lean();
		eq(
			`${tag} quest progress`,
			"quest",
			pq?.progress,
			Math.min(QUEST_GOAL, p.questDamage)
		);
		const contribution = await CommunityChallengeContributionModel.findOne({
			steamId: p.steamId,
			weekId: worldRef.weekId,
		}).lean();
		eq(
			`${tag} community contribution`,
			"community",
			contribution?.points ?? 0,
			COMMUNITY ? p.damage : 0
		);
		const playtime = await ServerPlaytimeModel.findOne({
			steamId: p.steamId,
		}).lean<{ total?: number }>();
		eq(`${tag} playtime seconds`, "playtime", playtime?.total ?? 0, p.playtime);
		const expectedXp =
			p.kills * ECONOMY_XP_BASE.kill +
			p.timeXpDrops * TIME_RATES.timeXpBase +
			(questDone ? QUESTS.normal.xp : 0);
		eq(`${tag} score (XP)`, "xp", profile.score ?? 0, expectedXp);
		if (p.medic) {
			const uc = await UserChallengeModel.findById(p.challengeId).lean();
			eq(
				`${tag} challenge progress`,
				"challenge",
				uc?.progress,
				Math.min(CHALLENGE_GOAL, p.heal)
			);
		}
		// Contract.
		const tasks = await ContractTaskModel.find({ runId: p.runId }).lean();
		const killTask = tasks.find((t) => String(t._id) === p.taskKillId);
		const dmgTask = tasks.find((t) => String(t._id) === p.taskDamageId);
		const run = await ContractRunModel.findById(p.runId).lean();
		const complete =
			p.contractKills >= CONTRACT_KILLS && p.contractDamage >= CONTRACT_DAMAGE;
		// Progress stops at completion (status leaves "active").
		if (!complete) {
			eq(
				`${tag} contract kills`,
				"contract",
				killTask?.progress,
				Math.min(CONTRACT_KILLS, p.contractKills)
			);
			eq(
				`${tag} contract damage`,
				"contract",
				dmgTask?.progress,
				Math.min(CONTRACT_DAMAGE, p.contractDamage)
			);
		}
		const turnedIn = p.turnIn.rows.some(
			(r) => r.box.terminal.get(r.seq)?.status === "applied"
		);
		let expectedStatus = "active";
		if (complete) {
			expectedStatus = turnedIn ? "rewarded" : "complete";
		}
		eq(`${tag} contract status`, "contract", run?.status, expectedStatus);
		if (complete && !p.notified) {
			mismatch.contractNoticeMissed = (mismatch.contractNoticeMissed ?? 0) + 1;
		}
		// Purchases: charged exactly for the ones answered applied.
		const applied = p.purchases.filter(
			(x) => x.box.terminal.get(x.seq)?.status === "applied"
		).length;
		const unresolved = p.purchases.filter(
			(x) => !x.box.terminal.has(x.seq)
		).length;
		eq(`${tag} purchases unresolved`, "purchase", unresolved, 0);
		const shop = await ShopPurchaseModel.countDocuments({
			requestId: /^game:/,
			userId: profile.userId,
		});
		eq(`${tag} shop purchases`, "purchase", shop, applied);
		eq(
			`${tag} items owned`,
			"purchase",
			await InventoryItemModel.countDocuments({
				itemId: worldRef.shopItemId,
				userId: profile.userId,
			}),
			applied
		);
		// Ledger by reason.
		const lines = await LedgerEntryModel.find({
			userId: profile.userId,
		}).lean();
		const sum = (
			cur: string,
			pred: (l: (typeof lines)[number]) => boolean = () => true
		) =>
			lines
				.filter((l) => l.currency === cur && pred(l))
				.reduce((a, l) => a + l.delta, 0);
		for (const cur of ["credits", "gems", "luckycoins"] as const) {
			eq(`${tag} ${cur} == sum(ledger)`, "wallet", profile[cur] ?? 0, sum(cur));
		}
		for (const l of lines) {
			const k = `${l.currency}|${l.reason}`;
			byReason[k] = (byReason[k] ?? 0) + l.delta;
		}
		const levelUp = sum("credits", (l) => /level/i.test(String(l.reason)));
		const challengeCredits =
			p.medic && p.heal >= CHALLENGE_GOAL ? CHALLENGE_REWARD_DOLLARS * 100 : 0;
		const contractCredits = turnedIn ? CONTRACT_REWARD_DOLLARS * 100 : 0;
		eq(
			`${tag} credits (seed + challenge + contract - purchases + level-ups)`,
			"credits",
			profile.credits ?? 0,
			SEED_CREDITS_CENTS +
				challengeCredits +
				contractCredits -
				applied * SHOP_PRICE_CENTS +
				levelUp
		);
		const questGems = sum("gems", (l) => /quest/i.test(String(l.reason)));
		eq(
			`${tag} gems (playtime)`,
			"gems",
			sum("gems", (l) => !/quest|streak/i.test(String(l.reason))),
			p.gems
		);
		eq(
			`${tag} quest gem grant`,
			"gems",
			questGems,
			questDone ? QUESTS.normal.gems : 0
		);
		eq(`${tag} lucky coins`, "lucky", profile.luckycoins ?? 0, p.lucky);
		// Ledger lines unique per event.
		const seen = new Set<string>();
		for (const l of lines.filter((x) => x.refType === "GameEvent")) {
			const key = `${l.refId}|${l.currency}|${l.reason}`;
			checks += 1;
			if (seen.has(key)) {
				mismatch.ledgerDup = (mismatch.ledgerDup ?? 0) + 1;
				failures.push(`${tag} duplicate ledger line ${key}`);
			}
			seen.add(key);
		}
	}
	return {
		byReason,
		checks,
		failures,
		gameEvents: { byStatus, clamped, durations, gapSkipped },
		mismatch,
	};
}
