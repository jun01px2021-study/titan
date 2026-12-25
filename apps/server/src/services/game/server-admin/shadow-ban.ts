// server-admin: the `shadowBan` section (#261), read by titan-admin
// (titan-admin/shadowban.sp). It says whether and until when, never why or by
// whom: the reason stays on the staff pages.
import { ShadowBanModel } from "@hype/db";
import type { ShadowBanSection } from "@hype/game-contract";
import type { z } from "zod";

import { activeShadowBanFilter } from "../../core/shadow-bans";
import type { GameServerCtx } from "../core/types";
import { toUnix } from "./util";

/**
 * Official servers only. Another server with a capability may read private
 * sections too, and its owner is not our staff: it is always told "no".
 */
export async function loadShadowBan(
	steamId: string,
	now: Date,
	server: Pick<GameServerCtx, "trust">
): Promise<z.infer<typeof ShadowBanSection>> {
	const ban =
		server.trust === "official"
			? await ShadowBanModel.findOne(
					{ ...activeShadowBanFilter(now), steamId },
					{ expiresAt: 1 }
				)
					.sort({ createdAt: -1 })
					.lean<{ expiresAt: Date }>()
			: null;
	return { active: ban !== null, expiresAt: toUnix(ban?.expiresAt) };
}
