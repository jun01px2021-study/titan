// The checks at the end: the database must match the ground truth exactly.
import {
	CommunityChallengeContributionModel,
	CommunityChallengeWeekModel,
	GameEventModel,
	InventoryItemModel,
	LedgerEntryModel,
	PlayerQuestModel,
	ProfileModel,
	ServerPlaytimeModel,
	ShopPurchaseModel,
	UserChallengeModel,
} from "@hype/db";
import {
	type BatchResponse,
	ECONOMY_XP_BASE,
	QUESTS,
} from "@hype/game-contract";

import {
	CHALLENGE_GOAL,
	QUEST_GOAL,
	SHOP_PRICE_CENTS,
} from "./game-sim-options";
import type { Player } from "./game-sim-players";
import type { PluginBox } from "./game-sim-plugin";
import type { Oid, World } from "./game-sim-world";

/* ---------------------------------- checks ---------------------------------- */

const GAME_REQUEST_ID = /^game:/;
export const failures: string[] = [];
export let passed = 0;

export function check(label: string, ok: boolean, detail = "") {
	if (ok) {
		passed += 1;
	} else {
		failures.push(`${label}${detail ? `: ${detail}` : ""}`);
	}
}

export function eq(label: string, actual: unknown, expected: unknown) {
	check(
		label,
		actual === expected,
		`expected ${String(expected)}, got ${String(actual)}`
	);
}

async function stateFingerprint(steamIds: string[]) {
	const profiles = await ProfileModel.find(
		{ steamId: { $in: steamIds } },
		{ credits: 1, gems: 1, luckycoins: 1, score: 1, stats: 1, steamId: 1 }
	)
		.sort({ steamId: 1 })
		.lean();
	const events = await GameEventModel.countDocuments({});
	const ledger = await LedgerEntryModel.countDocuments({});
	return JSON.stringify({ events, ledger, profiles });
}

async function checkPlayer(p: Player, world: World) {
	for (const { box, id, offline } of p.purchaseIds) {
		const r = box.terminal.get(id);
		eq(
			`${p.name} purchase ${id} ${offline ? "(during the outage)" : ""}`,
			r?.status === "expired" ? `expired ${r.code}` : r?.status,
			offline ? "expired DEADLINE" : "applied"
		);
		if (r?.status === "applied") {
			p.purchases += 1;
		}
	}
	const tag = `${p.name} (${p.steamId})`;
	const profile = await ProfileModel.findOne({ steamId: p.steamId }).lean<{
		credits?: number;
		gems?: number;
		luckycoins?: number;
		score?: number;
		stats?: Record<string, number>;
		userId: Oid;
	}>();
	if (!profile) {
		check(`${tag} profile`, false, "missing");
		return;
	}
	eq(`${tag} stats.kills`, profile.stats?.kills ?? 0, p.kills);
	eq(`${tag} stats.deaths`, profile.stats?.deaths ?? 0, p.deaths);
	eq(`${tag} stats.questsCompleted`, profile.stats?.questsCompleted ?? 0, 1);

	const pq = await PlayerQuestModel.findById(p.questId).lean();
	eq(
		`${tag} quest progress`,
		pq?.progress,
		Math.min(QUEST_GOAL, p.questDamage)
	);
	check(`${tag} quest completedAt`, Boolean(pq?.completedAt));

	const contribution = await CommunityChallengeContributionModel.findOne({
		steamId: p.steamId,
		weekId: world.weekId,
	}).lean();
	eq(`${tag} community contribution`, contribution?.points ?? 0, p.totalDamage);

	const playtime = await ServerPlaytimeModel.findOne({
		steamId: p.steamId,
	}).lean<{
		total?: number;
	}>();
	eq(`${tag} playtime seconds`, playtime?.total ?? 0, p.playtimeTeam);

	// AFK seconds earn Time Played XP in full (85 XP per 300 s, #799).
	const timeXp = Math.floor(p.playtimeTeam / 300) * 85;
	const expectedXp = p.kills * ECONOMY_XP_BASE.kill + timeXp + QUESTS.normal.xp;
	eq(`${tag} score (XP)`, profile.score ?? 0, expectedXp);

	if (p.medic) {
		const uc = await UserChallengeModel.findById(p.challengeId).lean();
		eq(
			`${tag} challenge progress`,
			uc?.progress,
			Math.min(CHALLENGE_GOAL, p.heal)
		);
		eq(
			`${tag} challenge status`,
			uc?.status,
			p.heal >= CHALLENGE_GOAL ? "completed" : "active"
		);
	}

	const purchases = await ShopPurchaseModel.countDocuments({
		requestId: GAME_REQUEST_ID,
		userId: profile.userId,
	});
	eq(`${tag} shop purchases`, purchases, p.purchases);
	eq(
		`${tag} items owned`,
		await InventoryItemModel.countDocuments({
			itemId: world.shopItemId,
			userId: profile.userId,
		}),
		p.purchases
	);
	await checkLedger(tag, profile, p);
}

async function checkLedger(
	tag: string,
	profile: {
		credits?: number;
		gems?: number;
		luckycoins?: number;
		userId: Oid;
	},
	p: Player
) {
	const lines = await LedgerEntryModel.find({ userId: profile.userId }).lean();
	for (const currency of ["credits", "gems", "luckycoins"] as const) {
		const sum = lines
			.filter((l) => l.currency === currency)
			.reduce((a, l) => a + l.delta, 0);
		eq(`${tag} ${currency} == sum(ledger)`, profile[currency] ?? 0, sum);
	}
	const byReason = (reason: string, currency: string) =>
		lines.filter((l) => l.reason === reason && l.currency === currency);
	const buys = byReason("game:store.purchase", "credits");
	eq(`${tag} purchase ledger lines`, buys.length, p.purchases);
	eq(
		`${tag} purchase total`,
		buys.reduce((a, l) => a + l.delta, 0),
		-p.purchases * SHOP_PRICE_CENTS
	);
	eq(
		`${tag} quest gem lines`,
		byReason("game:quests.completed", "gems").length,
		1
	);
	const seen = new Set<string>();
	for (const l of lines.filter((x) => x.refType === "GameEvent")) {
		const key = `${l.refId}|${l.currency}|${l.reason}`;
		check(`${tag} ledger line unique per event`, !seen.has(key), key);
		seen.add(key);
	}
	const refIds = [
		...new Set(
			lines.filter((l) => l.refType === "GameEvent").map((l) => l.refId)
		),
	];
	const applied = await GameEventModel.countDocuments({
		_id: { $in: refIds },
		status: "applied",
	});
	eq(`${tag} ledger lines tied to applied events`, applied, refIds.length);
	// Shop purchases go through the website purchase path: the debit refs the
	// ShopPurchase, whose requestId is `game:<eventId>` of an applied event.
	const purchaseLines = lines.filter((x) => x.refType === "ShopPurchase");
	const seenPurchases = new Set<string>();
	for (const l of purchaseLines) {
		const key = `${l.refId}|${l.currency}`;
		check(
			`${tag} ledger line unique per purchase`,
			!seenPurchases.has(key),
			key
		);
		seenPurchases.add(key);
	}
	const purchaseIds = [...new Set(purchaseLines.map((l) => l.refId))];
	const shopPurchases = await ShopPurchaseModel.find(
		{ _id: { $in: purchaseIds } },
		{ requestId: 1 }
	).lean();
	const purchaseEvents = await GameEventModel.countDocuments({
		eventId: {
			$in: shopPurchases.map((x) => x.requestId.replace(GAME_REQUEST_ID, "")),
		},
		status: "applied",
		type: "store.purchase",
	});
	eq(
		`${tag} purchase lines tied to applied store.purchase events`,
		purchaseEvents,
		purchaseIds.length
	);
}

/**
 * Stale replay of every acknowledged batch: all duplicates, no state change.
 * Bodies of a superseded boot (the plugin restarted) are refused with 409
 * BOOT_SUPERSEDED; re-sent under the current boot they are duplicates too.
 */
export async function staleReplay(boxes: PluginBox[], players: Player[]) {
	const steamIds = players.map((p) => p.steamId);
	const before = await stateFingerprint(steamIds);
	const statuses: Record<string, number> = {};
	const count = (key: string) => {
		statuses[key] = (statuses[key] ?? 0) + 1;
	};
	const send = async (box: PluginBox, body: unknown) => {
		const res = await box.request("POST", "/events:batch", body);
		const json = (await res.json()) as Partial<BatchResponse> & {
			error?: { code?: string };
		};
		if (!json.results) {
			count(`http ${res.status} ${json.error?.code ?? "?"}`);
			return;
		}
		for (const r of json.results) {
			count(r.status);
		}
	};
	let oldBoot = 0;
	for (const box of boxes) {
		for (const body of box.sentBodies as {
			server: { bootId: string };
		}[]) {
			// biome-ignore lint/performance/noAwaitInLoops: replayed sequentially
			await send(box, body);
			if (body.server.bootId !== box.bootId) {
				oldBoot += 1;
				await send(box, {
					...body,
					server: { ...body.server, bootId: box.bootId },
				});
			}
		}
	}
	const after = await stateFingerprint(steamIds);
	const { duplicate = 0, ...others } = statuses;
	const superseded = others["http 409 BOOT_SUPERSEDED"] ?? 0;
	check(
		"stale replay answered only `duplicate` (409 for a superseded boot)",
		duplicate > 0 &&
			superseded === oldBoot &&
			Object.keys(others).every((k) => k === "http 409 BOOT_SUPERSEDED"),
		JSON.stringify(statuses)
	);
	check("stale replay changed nothing", before === after);
	return statuses;
}

async function checkBox(box: PluginBox, expectedExpired: Set<string>) {
	eq(`${box.name} outbox drained`, box.outbox.length, 0);
	const stored = await GameEventModel.countDocuments({
		installId: box.installId,
	});
	eq(`${box.name} one GameEvent per emitted event`, stored, box.emitted);
	const notApplied = await GameEventModel.find(
		{
			eventId: { $nin: [...expectedExpired] },
			installId: box.installId,
			status: { $ne: "applied" },
		},
		{ code: 1, seq: 1, status: 1, type: 1 }
	).lean();
	check(
		`${box.name} every event applied (but the outage purchase)`,
		notApplied.length === 0,
		JSON.stringify(notApplied.slice(0, 5))
	);
	const clamped = await GameEventModel.countDocuments({
		clamped: true,
		installId: box.installId,
	});
	eq(`${box.name} no counter clamped`, clamped, 0);
}

export async function assertAll(
	boxes: PluginBox[],
	players: Player[],
	world: World,
	mover: Player
) {
	for (const box of boxes) {
		// biome-ignore lint/performance/noAwaitInLoops: two servers
		await checkBox(
			box,
			new Set(
				players.flatMap((p) =>
					p.purchaseIds.filter((x) => x.offline).map((x) => x.id)
				)
			)
		);
	}
	const week = await CommunityChallengeWeekModel.findById(world.weekId).lean();
	eq(
		"community week progress == sum of all damage (2 servers)",
		week?.progress,
		players.reduce((a, p) => a + p.totalDamage, 0)
	);
	for (const p of players) {
		// biome-ignore lint/performance/noAwaitInLoops: readable sequential checks
		await checkPlayer(p, world);
	}
	const snap = await mover.box.snapshot(mover.steamId);
	const flat = (snap.body?.flat ?? {}) as Partial<
		Record<string, Record<string, string>>
	>;
	const moverProfile = await ProfileModel.findOne({
		steamId: mover.steamId,
	}).lean();
	eq(
		"snapshot wallet.credits matches the database",
		flat.wallet?.["wallet.credits"],
		String(moverProfile?.credits ?? 0)
	);
}
