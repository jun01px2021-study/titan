// Game domain router: the theme of the map each game server runs and the
// presets of staff (server-admin domain, titantf/titan#330, #1857; contract
// packages/game-contract/src/domains/server-themes.ts). Mounted by ../index.ts
// at /api/game/v1 behind the Bearer server-token middleware. A server writes
// only its own report; what an admin on it does to the presets or to every
// server is checked in services/servers/theme-presets-game.ts.
//
//   POST /themes/report           at every map start and after every change
//   GET  /themes/presets          at every map start, every half hour and when
//                                 the website says so (`sm_theme presets`)
//   POST /themes/presets/save     an admin saves, changes or renames a preset
//   POST /themes/presets/delete   ... or deletes one
//   POST /themes/every            ... or puts a theme on every server
import {
	MapThemeEveryBody,
	MapThemeEveryResponse,
	MapThemePresetDeleteBody,
	MapThemePresetSaveBody,
	MapThemePresetSaveResponse,
	MapThemePresetsResponse,
	ThemeReportBody,
	ThemeReportResponse,
} from "@hype/game-contract";
import { Hono } from "hono";

import { validate } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import {
	gameThemePresets,
	PRESET_LOOK_UNKNOWN,
	PRESET_TITLE_TAKEN,
	PRESETS_FULL,
	THEME_UNKNOWN,
} from "../../../services/servers/theme-presets";
import {
	chooseEverywhereInGame,
	deletePresetInGame,
	savePresetInGame,
} from "../../../services/servers/theme-presets-game";
import { recordThemeReport } from "../../../services/servers/themes";
import { type GameEnv, gameServer, perServerLimit } from "../auth";

export const serverThemesGameRoutes = new Hono<GameEnv>()
	.post(
		"/themes/report",
		describe({
			response: ThemeReportResponse,
			summary:
				"Report the sky, light and fog theme of the calling server's map",
			tags: ["game"],
		}),
		perServerLimit("game.themes.report", 30),
		validate("json", ThemeReportBody),
		async (c) => {
			await recordThemeReport(gameServer(c)._id, c.req.valid("json"));
			return c.json(ThemeReportResponse.parse({ ok: true }));
		}
	)
	.get(
		"/themes/presets",
		describe({
			response: MapThemePresetsResponse,
			summary: "The map theme presets of staff, for every server",
			tags: ["game"],
		}),
		perServerLimit("game.themes.presets", 30),
		async (c) => c.json(MapThemePresetsResponse.parse(await gameThemePresets()))
	)
	.post(
		"/themes/presets/save",
		describe({
			errors: [PRESET_TITLE_TAKEN, PRESETS_FULL, PRESET_LOOK_UNKNOWN],
			response: MapThemePresetSaveResponse,
			summary: "Save, change or rename a map theme preset for an admin in game",
			tags: ["game"],
		}),
		perServerLimit("game.themes.presets.save", 20),
		validate("json", MapThemePresetSaveBody),
		async (c) =>
			c.json(
				MapThemePresetSaveResponse.parse(
					await savePresetInGame(gameServer(c), c.req.valid("json"))
				)
			)
	)
	.post(
		"/themes/presets/delete",
		describe({
			response: MapThemePresetsResponse,
			summary: "Delete a map theme preset for an admin in game",
			tags: ["game"],
		}),
		perServerLimit("game.themes.presets.delete", 20),
		validate("json", MapThemePresetDeleteBody),
		async (c) =>
			c.json(
				MapThemePresetsResponse.parse(
					await deletePresetInGame(gameServer(c), c.req.valid("json"))
				)
			)
	)
	.post(
		"/themes/every",
		describe({
			errors: [THEME_UNKNOWN],
			response: MapThemeEveryResponse,
			summary: "Put a map theme on every server for an admin in game",
			tags: ["game"],
		}),
		perServerLimit("game.themes.every", 10),
		validate("json", MapThemeEveryBody),
		async (c) =>
			c.json(
				MapThemeEveryResponse.parse({
					servers: await chooseEverywhereInGame(
						gameServer(c),
						c.req.valid("json")
					),
				})
			)
	);
