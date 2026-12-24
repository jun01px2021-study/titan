// biome-ignore-all lint/complexity/noExcessiveCognitiveComplexity: a probe harness whose phases (setup, gameplay loop, verification) read top to bottom
// What a player does: play a window, buy an item, turn in a contract.
import { localTime } from "../../src/services/game/economy/clock";
import { ECONOMY_XP_BASE, gemsPerDrop, luckyPerCoin, TIME_RATES } from "./env";
import {
	COMMUNITY,
	int,
	PLAYERS,
	REGION,
	SHOP_LEGACY_ID,
	SHOP_PRICE_CENTS,
	WINDOW_SECONDS,
} from "./options";
import type { P } from "./players";
import { worldRef } from "./world";

/* --------------------------------- gameplay --------------------------------- */

/** AFK seconds earn like active seconds (#799). */
function addPlaytimeRewards(p: P, active: number, at: number) {
	if (active <= 0) {
		return;
	}
	const local = localTime(new Date(at * 1000), REGION);
	const state = {
		at: at * 1000,
		gemsEvent: "",
		humans: PLAYERS,
		isMvM: false,
		raid: { active: false, gamemode: "" },
		sponsor: null,
		xpEvent: "",
	};
	const g = p.accr.gemSec + active;
	const gemDrops = Math.floor(g / TIME_RATES.gemSeconds);
	p.accr.gemSec = g % TIME_RATES.gemSeconds;
	p.gems += gemDrops * gemsPerDrop({ local, name: p.name, plus: false, state });
	const l = p.accr.luckySec + active;
	p.lucky += Math.floor(l / TIME_RATES.luckySeconds) * luckyPerCoin(local);
	p.accr.luckySec = l % TIME_RATES.luckySeconds;
	const x = p.accr.xpSec + active;
	p.timeXpDrops += Math.floor(x / TIME_RATES.timeXpSeconds);
	p.accr.xpSec = x % TIME_RATES.timeXpSeconds;
}

/** One flush of a player's counters (the plugin's 15 s Counters_Flush). */
export function flushPlayer(p: P, to: number, gameplay = true) {
	const from = p.lastFlush;
	const seconds = to - from;
	if (seconds <= 0) {
		return;
	}
	const c = new Map<string, number>();
	const add = (k: string, d: number) => c.set(k, (c.get(k) ?? 0) + d);
	const scale = seconds / WINDOW_SECONDS;
	if (gameplay) {
		const hits = Math.round(int(10, 25) * Math.min(1.5, scale));
		let dmg = 0;
		for (let h = 0; h < hits; h += 1) {
			dmg += int(20, 150);
		}
		if (dmg > 0) {
			if (COMMUNITY) {
				add(`community:${worldRef.weekId}`, dmg);
			}
			add(`quest:${p.questId}`, dmg);
			add(`contract:${p.runId}:${p.taskDamageId}`, dmg);
			p.damage += dmg;
			p.questDamage += dmg;
			p.contractDamage += dmg;
		}
		if (p.medic && p.challengeId) {
			let healed = 0;
			const heals = Math.round(int(10, 25) * Math.min(1.5, scale));
			for (let h = 0; h < heals; h += 1) {
				healed += int(20, 120);
			}
			if (healed > 0) {
				add(`challenge:${p.challengeId}`, healed);
				p.heal += healed;
			}
		}
		const kills = int(0, 2);
		if (kills > 0) {
			add("stat:kills", kills);
			add("xp:kill", kills * ECONOMY_XP_BASE.kill * 1000);
			add(`contract:${p.runId}:${p.taskKillId}`, kills);
			p.kills += kills;
			p.contractKills += kills;
		}
		const deaths = int(0, 2);
		if (deaths > 0) {
			add("stat:deaths", deaths);
			p.deaths += deaths;
		}
	}
	add(`playtime:${p.team === 2 ? "red" : "blu"}`, seconds);
	p.playtime += seconds;
	if (p.afkEvery > 0 && Math.floor(to / WINDOW_SECONDS) % p.afkEvery === 0) {
		add("playtime:afk", seconds);
	}
	p.active += seconds;
	addPlaytimeRewards(p, seconds, to);
	p.box.emit(
		"counters.delta",
		p.steamId,
		{
			counters: [...c].map(([key, delta]) => ({ delta, key })),
			from,
			to,
		},
		{ occurredAt: to }
	);
	p.lastFlush = to;
}

export function buy(p: P) {
	const row = p.box.emit(
		"store.purchase",
		p.steamId,
		{
			expectedUnitPriceCents: SHOP_PRICE_CENTS,
			itemRef: String(SHOP_LEGACY_ID),
			quantity: 1,
		},
		{ failIfOffline: true, immediate: true }
	);
	if (row) {
		p.purchases.push({ box: p.box, seq: row.seq });
	} else {
		p.failFastPurchases += 1;
	}
}

export function tryTurnIn(p: P) {
	if (!p.runId) {
		return;
	}
	if (
		p.turnIn.rows.some(
			(r) =>
				!r.box.terminal.has(r.seq) ||
				r.box.terminal.get(r.seq)?.status === "applied"
		)
	) {
		return; // one in flight, or already rewarded
	}
	p.turnIn.attempts += 1;
	const row = p.box.emit(
		"contracts.turnIn",
		p.steamId,
		{ runId: p.runId },
		{ failIfOffline: true, immediate: true }
	);
	if (row) {
		p.turnIn.rows.push({ box: p.box, seq: row.seq });
	} else {
		p.turnIn.failFast += 1;
	}
}
