// Public feature flag reads. Admins switch the registry flags with the admin
// routes; the factions switch changes only with the server's environment,
// `hud` with TF2's HUD files on this server, `servers` with the game server
// registry, `sleigh` with the calendar and `withdraw` with the trade bot's
// settings.
import type { FeatureSwitches } from "@hype/contracts/feature-switches";
import {
	featureFlagsResponseSchema,
	featureSwitchesResponseSchema,
} from "@hype/contracts/flags";
import { isSleighOpen } from "@hype/contracts/sleigh-season";
import { Hono } from "hono";

import { ENV } from "../../env.server";
import { featureOn } from "../../lib/feature-gate";
import { type AppEnv, cacheFor } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { getFlags } from "../../services/core/flags";
import { serversLive } from "../../services/servers/servers-live";
import { serverHudBase } from "../../services/tf2/hud/base";
import { tradebotConfigFromEnv } from "../../services/tradebot/config";
import { itemOrdersOpen } from "../../services/tradebot/payout-order";

const tradebot = tradebotConfigFromEnv(ENV);

export const flagsRoutes = new Hono<AppEnv>()
	/** GET /api/core/flags → { [key]: boolean } for every registered flag (public). */
	.get(
		"/",
		describe({
			response: featureFlagsResponseSchema,
			summary: "Feature flags (every registered flag, on or off)",
			tags: ["core"],
		}),
		async (c) => {
			cacheFor(c, 30);
			return c.json(await getFlags());
		}
	)
	/**
	 * GET /api/core/flags/switches → { factions, hud, servers, sleigh, withdraw }: whether
	 * FACTIONS_API_ENABLED lets /api/factions answer (lib/feature-gate.ts),
	 * whether this server has TF2's HUD files for the HUD builder
	 * (TF2_HUD_BASE_DIR), whether any game server is registered
	 * (services/servers/servers-live.ts), whether Smissmas Sleigh Run is open
	 * (every December) and whether the trade bot takes orders of TF2 items (services/tradebot/payout-order.ts), so clients hide every
	 * link to a section that is off or empty (public).
	 */
	.get(
		"/switches",
		describe({
			response: featureSwitchesResponseSchema,
			summary:
				"Feature switches (factions, HUD builder, server list, Sleigh Run, item withdrawals; on or off)",
			tags: ["core"],
		}),
		async (c) => {
			cacheFor(c, 30);
			const now = new Date();
			const body: FeatureSwitches = {
				factions: featureOn("FACTIONS_API_ENABLED"),
				hud: serverHudBase.ready(),
				servers: await serversLive(),
				sleigh: isSleighOpen(now),
				withdraw: await itemOrdersOpen(tradebot, now),
			};
			return c.json(body);
		}
	);
