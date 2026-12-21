// Player jobs (paid player contracts, services/player-contracts, "workshop
// contracts" to players) in the contract handlers of ./contracts.ts. The
// fail-closed PLAYER_JOBS_COMMUNITY_ENABLED flag holds them off on community
// servers (money.md 2: a community server could produce paid completions):
// while it is not exactly true, a community or dev server neither offers,
// accepts, counts nor pays a player job. Official servers and the website
// always do; the flag used to hold them off there too, so every workshop
// contract listed in the ConTracker answered "Failed to fetch" (#1174).
import type { mongoose } from "@hype/db";
import type { RewardView } from "@hype/game-contract";

import { featureOn } from "../../../lib/feature-gate";
import {
	acceptPlayerContract,
	payPlayerTurnIn,
} from "../../player-contracts/game";
import type { EventCtx } from "../core/registry";
import type { GameServerCtx } from "../core/types";
import type { ContractInfo } from "./contract-info";

type Id = mongoose.Types.ObjectId;

/** Whether this server (or the website, `official`) may offer, count and pay player jobs. */
export const playerJobsAllowed = (server: Pick<GameServerCtx, "trust">) =>
	server.trust === "official" || featureOn("PLAYER_JOBS_COMMUNITY_ENABLED");

function rejectWhenOff(ctx: EventCtx): void {
	if (!playerJobsAllowed(ctx.server)) {
		ctx.reject(
			"CONTRACT_DISABLED",
			"This contract is not available right now."
		);
	}
}

/** `contracts.accept` of a player job: the flag, then its gates and hold. */
export async function acceptPlayerJob(
	ctx: EventCtx,
	info: Pick<ContractInfo, "id">
): Promise<void> {
	rejectWhenOff(ctx);
	await acceptPlayerContract(ctx, info.id);
}

/**
 * `contracts.turnIn` of a player job (the run is already flipped to
 * rewarded; a reject rolls that back): paid from the author's escrow, never
 * through the reward kernel (it mints).
 */
export async function turnInPlayerJob(
	ctx: EventCtx,
	run: {
		_id: Id;
		acceptedAt?: Date | null;
		completedAt?: Date | null;
		contractId: Id;
		userId: Id;
	},
	info: Pick<ContractInfo, "id" | "name">
): Promise<{ name: string; rewards: RewardView[]; skipped: string[] }> {
	rejectWhenOff(ctx);
	const paid = await payPlayerTurnIn(ctx, run, info);
	return { name: info.name, ...paid };
}
