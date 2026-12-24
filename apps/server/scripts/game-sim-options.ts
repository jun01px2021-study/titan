// The options of one simulated run, its fixed numbers and its random numbers.
import { seededRng } from "./rng";

/* ---------------------------------- options --------------------------------- */

function argNumber(name: string, fallback: number): number {
	const i = process.argv.indexOf(`--${name}`);
	const raw = i >= 0 ? Number(process.argv[i + 1]) : Number.NaN;
	return Number.isFinite(raw) ? raw : fallback;
}

export const SEED = argNumber("seed", 20_261_023);
/** 15 s counter windows per player (36 = 9 minutes of play). */
export const WINDOWS = Math.min(argNumber("windows", 36), 36);
export const PLAYERS_PER_SERVER = Math.min(argNumber("players", 6), 12);
export const WINDOW_SECONDS = 15;
export const OUTAGE = {
	from: Math.floor(WINDOWS / 3),
	to: Math.floor(WINDOWS / 2),
};
export const MOVE_AT = Math.floor(WINDOWS / 2) + 1;
export const SHOP_LEGACY_ID = 7001;
export const SHOP_PRICE_CENTS = 500;
export const SEED_CREDITS_CENTS = 10_000;
export const QUEST_GOAL = 20_000;
export const CHALLENGE_GOAL = 30_000;
export const CHALLENGE_REWARD_DOLLARS = 5;

process.env.TEST_DATABASE_URL ??=
	"mongodb://127.0.0.1:27017/hype_test_game_sim?replicaSet=rs0";

export const { int, rand } = seededRng(SEED);
