// The arcade game boards (#474): every game has a board with words of its
// own, the board and the "Play" button lead to pages that exist, and the
// sitemap lists each board with the arcade leaderboard.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	ARCADE_BOARD_GAMES,
	isArcadeBoardGame,
} from "@hype/contracts/arcade-boards";

import { sectionPaths } from "@/lib/seo-sitemap";

import {
	ARCADE_BOARD_INFO,
	ARCADE_BOARD_PATHS,
	ARCADE_BOARDS_PATH,
	arcadeGamePath,
} from "./arcade-boards";

const SITE = join(import.meta.dir, "../app/(site)");

describe("arcade game boards", () => {
	test("every game has its own name and words", () => {
		const infos = ARCADE_BOARD_GAMES.map((game) => ARCADE_BOARD_INFO[game]);
		for (const key of ["description", "empty", "name"] as const) {
			expect(new Set(infos.map((info) => info[key])).size).toBe(infos.length);
		}
	});

	test("every game has a page to play it on, and the boards one page", () => {
		for (const game of ARCADE_BOARD_GAMES) {
			expect(existsSync(join(SITE, arcadeGamePath(game), "page.tsx"))).toBe(
				true
			);
		}
		expect(existsSync(join(SITE, ARCADE_BOARDS_PATH, "[game]/page.tsx"))).toBe(
			true
		);
	});

	test("only the listed games are games", () => {
		expect(isArcadeBoardGame("jackpot")).toBe(true);
		expect(isArcadeBoardGame("giveaways")).toBe(false);
		expect(isArcadeBoardGame("toString")).toBe(false);
	});

	test("the sitemap lists each board with the arcade leaderboard", () => {
		expect(sectionPaths([ARCADE_BOARDS_PATH])).toEqual([
			ARCADE_BOARDS_PATH,
			...ARCADE_BOARD_PATHS,
		]);
		expect(ARCADE_BOARD_PATHS).toContain("/leaderboards/arcade/jackpot");
	});
});
