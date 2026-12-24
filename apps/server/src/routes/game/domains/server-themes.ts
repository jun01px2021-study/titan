// Game domain router: the theme of the map each game server runs (server-admin
// domain, titantf/titan#330; contract
// packages/game-contract/src/domains/server-themes.ts). Mounted by ../index.ts
// at /api/game/v1 behind the Bearer server-token middleware; each server writes
// only its own record.
//
//   POST /themes/report   at every map start and after every change
import { ThemeReportBody, ThemeReportResponse } from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { recordThemeReport } from "../../../services/servers/themes";
import { type GameEnv, gameServer, perServerLimit } from "../auth";

export const serverThemesGameRoutes = new Hono<GameEnv>().post(
	"/themes/report",
	describe({
		response: ThemeReportResponse,
		summary: "Report the sky, light and fog theme of the calling server's map",
		tags: ["game"],
	}),
	perServerLimit("game.themes.report", 30),
	validate("json", ThemeReportBody),
	async (c) => {
		await recordThemeReport(gameServer(c)._id, c.req.valid("json"));
		return c.json(ThemeReportResponse.parse({ ok: true }));
	}
);
