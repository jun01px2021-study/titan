// The simulated players, their accounts and what they do in a window.
import {
	GameQuestStateModel,
	PlayerQuestModel,
	ProfileModel,
	UserChallengeModel,
} from "@hype/db";
import { credit } from "@hype/db/lib/wallet";
import { ECONOMY_XP_BASE } from "@hype/game-contract";

import {
	int,
	PLAYERS_PER_SERVER,
	SEED_CREDITS_CENTS,
	WINDOW_SECONDS,
} from "./game-sim-options";
import type { PluginBox } from "./game-sim-plugin";
import type { seedWorld } from "./game-sim-world";

/* ----------------------------------- players ---------------------------------- */

export interface Player {
	afkEvery: number;
	box: PluginBox;
	challengeId?: string;
	deaths: number;
	heal: number;
	kills: number;
	medic: boolean;
	name: string;
	playtimeTeam: number;
	/** Purchase events; the expected charges are those answered `applied`. */
	purchaseIds: { box: PluginBox; id: string; offline: boolean }[];
	purchases: number;
	questDamage: number;
	questId?: string;
	steamId: string;
	team: number;
	totalDamage: number;
}

export function makePlayers(s1: PluginBox, s2: PluginBox): Player[] {
	const out: Player[] = [];
	for (let i = 0; i < PLAYERS_PER_SERVER * 2; i += 1) {
		out.push({
			afkEvery: i === 1 ? 3 : 0,
			box: i < PLAYERS_PER_SERVER ? s1 : s2,
			deaths: 0,
			heal: 0,
			kills: 0,
			medic: i % PLAYERS_PER_SERVER === 2,
			name: `Sim Player ${i + 1}`,
			playtimeTeam: 0,
			purchaseIds: [],
			purchases: 0,
			questDamage: 0,
			steamId: String(76_561_198_000_100_001n + BigInt(i)),
			team: i % 2 === 0 ? 2 : 3,
			totalDamage: 0,
		});
	}
	return out;
}

/** Website-side state a real player would already have (quest, challenge, credits). */
export async function provision(
	players: Player[],
	world: Awaited<ReturnType<typeof seedWorld>>
) {
	for (const p of players) {
		// biome-ignore lint/performance/noAwaitInLoops: small, sequential seeding
		const profile = await ProfileModel.findOne({ steamId: p.steamId }).lean();
		if (!profile) {
			throw new Error(`no profile for ${p.steamId}`);
		}
		await credit(profile.userId, "credits", SEED_CREDITS_CENTS, {
			reason: "sim.seed",
		});
		await GameQuestStateModel.updateOne(
			{ userId: profile.userId },
			{ $set: { lastDropAt: new Date(), steamId: p.steamId } },
			{ upsert: true }
		);
		const pq = await PlayerQuestModel.create({
			progress: 0,
			questId: world.questId,
			receivedAt: new Date(Date.now() - 60_000),
			status: 0,
			steamId: p.steamId,
			userId: profile.userId,
		});
		p.questId = String(pq._id);
		if (p.medic) {
			const uc = await UserChallengeModel.create({
				challengeId: world.challengeId,
				setId: world.setId,
				steamId: p.steamId,
				userId: profile.userId,
			});
			p.challengeId = String(uc._id);
		}
	}
}

/** One 15 s window of play: thousands of AddCounter calls over the run. */
export function playWindow(p: Player, w: number, weekId: string): number {
	let calls = 0;
	const hits = int(10, 25);
	for (let h = 0; h < hits; h += 1) {
		const dmg = int(20, 150);
		p.box.addCounter(p.steamId, `community:${weekId}`, dmg);
		p.box.addCounter(p.steamId, `quest:${p.questId}`, dmg);
		p.totalDamage += dmg;
		p.questDamage += dmg;
		calls += 2;
	}
	if (p.medic && p.challengeId) {
		const heals = int(10, 25);
		for (let h = 0; h < heals; h += 1) {
			const amount = int(20, 120);
			p.box.addCounter(p.steamId, `challenge:${p.challengeId}`, amount);
			p.heal += amount;
			calls += 1;
		}
	}
	const kills = int(0, 2);
	for (let k = 0; k < kills; k += 1) {
		p.box.addCounter(p.steamId, "stat:kills", 1);
		p.box.addCounter(p.steamId, "xp:kill", ECONOMY_XP_BASE.kill * 1000);
		calls += 2;
	}
	p.kills += kills;
	const deaths = int(0, 2);
	if (deaths > 0) {
		p.box.addCounter(p.steamId, "stat:deaths", deaths);
		p.deaths += deaths;
		calls += 1;
	}
	const team = p.team === 2 ? "red" : "blu";
	p.box.addCounter(p.steamId, `playtime:${team}`, WINDOW_SECONDS);
	p.playtimeTeam += WINDOW_SECONDS;
	const afk = p.afkEvery > 0 && w % p.afkEvery === 0 ? WINDOW_SECONDS : 0;
	if (afk > 0) {
		p.box.addCounter(p.steamId, "playtime:afk", afk);
	}
	return calls + 1;
}
