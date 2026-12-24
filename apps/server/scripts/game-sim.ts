// End-to-end simulation of the Game API v1 (docs/game/ARCHITECTURE.md §14).
//
// Boots the real Hono app against a throw-away TEST database, serves it over
// real HTTP (Bun.serve), registers two GameServers with per-server Bearer
// tokens (sha256 stored, `rotateServerToken`) and drives them with a client
// that reproduces titan-api's outbox semantics: install id + per-install seq,
// per-player chains (`prevSeq`), connection-scoped sessions, debounced
// counters, batches of <= 200 events, ack-delete, retry with backoff.
//
// Traffic: players connect (snapshot fetch + ETag 304), thousands of
// damage / heal / kill counter deltas aggregated into `counters.delta`
// windows (community week, quest, challenge, stats, XP, playtime), shop
// purchases, a player moving between servers, end-of-session flushes.
// Chaos: lost responses, duplicated and concurrently re-sent batches,
// reversed and odd/even-split batches (chain gaps -> retry), a plugin reboot,
// an API outage (the HTTP listener is stopped while both servers keep
// queueing, then restarted), and a stale replay of already-acked batches.
//
// It then asserts exactly-once effects against the client-side tallies:
// stats, quest/challenge/community progress, playtime, XP, purchases, and the
// wallet invariant (balance == sum of ledger lines, each line tied to one
// applied GameEvent). Exit code 1 on any failed check.
//
//   TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_sim?replicaSet=rs0 \
//     bun run apps/server/scripts/game-sim.ts [--seed N] [--windows N] [--players N]
//
// Time: the API runs in this process and shares a virtual clock with the
// plugins (wall clock + a forward skip of 15 s per counter window), so ~9
// minutes of play take well under a minute while deadlines, the install clock
// and session windows are checked exactly as in production.
//
// The database name must contain "test"; it is DROPPED first. XP boost
// providers (wall-clock dependent: twilight, Friday, low player count) are
// suspended so XP is exact; level-up rewards (RNG credits) stay on and are
// checked through the ledger.
import { mongoose } from "@hype/db";

import { ApiHost } from "./game-sim-api";
import { assertAll, failures, passed, staleReplay } from "./game-sim-checks";
import { nowSeconds, RealDate } from "./game-sim-clock";
import { SEED, WINDOW_SECONDS, WINDOWS } from "./game-sim-options";
import { connectAll, play, registerServers } from "./game-sim-play";
import { makePlayers } from "./game-sim-players";
import type { PluginBox } from "./game-sim-plugin";
import { seedWorld } from "./game-sim-world";

async function main() {
	const { setupGameTests } = await import("../src/services/game/testing/setup");
	const started = RealDate.now();
	const app = await setupGameTests(
		[
			"Challenge",
			"ChallengeCategory",
			"ChallengeReward",
			"ChallengeSet",
			"CommunityChallenge",
			"CommunityChallengeContribution",
			"CommunityChallengeWeek",
			"LawModule",
			"PlayerQuest",
			"Quest",
			"ServerPlaytime",
			"ShopPurchase",
			"UserChallenge",
		],
		{ rewardPlugins: true }
	);
	// After setup: the app's typed `ENV` must load with the test env in place.
	const { suspendRewardPluginsForTests } = await import(
		"../src/services/game/core/rewards"
	);
	suspendRewardPluginsForTests({ xpBoosts: true });
	const host = new ApiHost(app);
	host.start();

	const boxes = await registerServers(host);
	const [s1, s2] = boxes as [PluginBox, PluginBox];
	const world = await seedWorld();
	const players = makePlayers(s1, s2);
	const t0 = nowSeconds();

	await connectAll(boxes, players, world, t0);
	const { deltaCalls, mover, outageSyncs } = await play(
		host,
		[s1, s2],
		players,
		world.weekId,
		t0
	);
	const replayStatuses = await staleReplay(boxes, players);
	await assertAll(boxes, players, world, mover);

	await host.stop();
	const report = {
		addCounterCalls: deltaCalls,
		boxes: boxes.map((b) => ({
			batches: b.stats.batches,
			emitted: b.emitted,
			httpErrors: b.stats.httpErrors,
			name: b.name,
			networkErrors: b.stats.networkErrors,
			statuses: b.stats.statuses,
		})),
		checks: { failed: failures.length, passed },
		outageSyncRounds: outageSyncs,
		players: players.length,
		replayStatuses,
		realSeconds: ((RealDate.now() - started) / 1000).toFixed(1),
		simulatedSeconds: WINDOWS * WINDOW_SECONDS,
		seed: SEED,
		windows: WINDOWS,
	};
	console.log(JSON.stringify(report, null, 2));
	for (const f of failures) {
		console.error(`FAIL ${f}`);
	}
	await mongoose.disconnect();
	process.exit(failures.length === 0 ? 0 : 1);
}

await main();
