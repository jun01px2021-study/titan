// Game domain: challenges-contracts — owned by the challenges-contracts domain (docs/game/ARCHITECTURE.md §15.2).
//
// Registers (called once by ../index.ts):
// - events `challenges.pin`, `challenges.quick.win` [value],
//   `contracts.accept` (imm), `contracts.abandon` (imm) [value],
//   `contracts.turnIn` (imm) [value], `tracking.set` (#748);
// - counter prefixes `challenge`, `community`, `contract` (ids must belong to
//   the event's user; others are returned in `ignored`);
// - snapshot sections `challenges`, `contracts`, `tracking` (private),
//   `community` (public) and the server section `community`;
// - challenge cards (#111): events `cards.*`, counter `card`, section `cards`,
//   all in ./cards.ts;
// - rev watches so website / job changes reach the game;
// - a players-chat `onPlaytime` listener: played seconds of the open contract.
// Reads live in routes/game/domains/challenges-contracts.ts; the overdue job in ./jobs.ts.
import {
	ChallengesSectionSchema,
	CommunitySectionSchema,
	CommunityServerSectionSchema,
	ContractsSectionSchema,
	challengesPin,
	challengesQuickWin,
	contractsAbandon,
	contractsAccept,
	contractsTurnIn,
	TrackingSectionSchema,
	trackingSet,
} from "@hype/game-contract";

import {
	registerCounterPrefix,
	registerEvent,
	registerRevWatch,
	registerServerSection,
	registerSnapshotSection,
} from "../core/registry";
import { onPlaytime } from "../players-chat";
import { registerCards } from "./cards";
import {
	applyChallengeCounters,
	applyPin,
	loadChallengesSection,
} from "./challenges";
import {
	applyCommunityCounters,
	loadCommunitySection,
	loadCommunityServerSection,
} from "./community";
import { applyContractCounters } from "./contract-counters";
import { addContractPlaytime } from "./contract-playtime";
import { loadContractsSection } from "./contract-section";
import { applyAbandon, applyAccept, applyTurnIn } from "./contracts";
import {
	loadTrackingSection,
	setTracked,
	trackNewRun,
} from "./player-tracking";
import { applyQuickWin } from "./quick";

export {
	armContractBooster,
	CONTRACT_BOOST_SECONDS,
	CONTRACT_BOOSTER_FUNCTION,
} from "./contract-booster";

let registered = false;

const userKey = (doc: Record<string, unknown>) =>
	doc.userId ? { userId: String(doc.userId) } : null;

/** Register the challenges-contracts domain's handlers. */
export function register(): void {
	if (registered) {
		return;
	}
	registered = true;

	registerEvent(challengesPin, (ctx, payload) => applyPin(ctx, payload));
	registerEvent(challengesQuickWin, (ctx, payload) =>
		applyQuickWin(ctx, payload)
	);
	registerEvent(contractsAccept, async (ctx, payload) => {
		const result = await applyAccept(ctx, payload);
		await trackNewRun(ctx, result.runId);
		return result;
	});
	registerEvent(contractsAbandon, (ctx, payload) => applyAbandon(ctx, payload));
	registerEvent(contractsTurnIn, (ctx, payload) => applyTurnIn(ctx, payload));
	registerEvent(trackingSet, (ctx, { id, kind, tracked }) =>
		setTracked(ctx, { id, kind }, tracked)
	);

	registerCounterPrefix("challenge", applyChallengeCounters);
	registerCounterPrefix("community", applyCommunityCounters);
	registerCounterPrefix("contract", applyContractCounters);
	// AFK seconds count too (#799).
	onPlaytime(async (ctx, { total }) => {
		await addContractPlaytime(ctx, total);
	});

	registerSnapshotSection("challenges", {
		load: loadChallengesSection,
		schema: ChallengesSectionSchema,
	});
	registerSnapshotSection("contracts", {
		load: loadContractsSection,
		schema: ContractsSectionSchema,
	});
	registerSnapshotSection("community", {
		load: loadCommunitySection,
		schema: CommunitySectionSchema,
	});
	registerSnapshotSection("tracking", {
		load: loadTrackingSection,
		schema: TrackingSectionSchema,
	});
	registerServerSection("community", {
		load: () => loadCommunityServerSection(),
		schema: CommunityServerSectionSchema,
	});

	registerRevWatch({
		collection: "user_challenges",
		keyOf: userKey,
		sections: ["challenges"],
	});
	registerRevWatch({
		collection: "contract_runs",
		// What the section shows: playtime and progress stamps are not reloads.
		fields: [
			"acceptedAt",
			"category",
			"contractId",
			"score",
			"status",
			"userId",
		],
		keyOf: userKey,
		sections: ["contracts"],
	});
	registerRevWatch({
		collection: "player_trackings",
		keyOf: userKey,
		sections: ["tracking"],
	});
	registerRevWatch({
		collection: "community_challenge_contributions",
		keyOf: userKey,
		sections: ["community"],
	});

	registerCards();
}
