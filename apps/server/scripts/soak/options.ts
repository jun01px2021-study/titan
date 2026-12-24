// The options of one soak run, its game clock, its log and its random numbers.
// Loading this file installs the scaled clock: import it before anything that
// reads the time.
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { sleep } from "bun";

import { seededRng } from "../rng";
import { installClock, pickClock, realNow } from "./clock";

/* ---------------------------------- options --------------------------------- */

function arg(name: string, fallback: string): string {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}
export const SERVERS = Number(arg("servers", "24"));
export const PLAYERS = Number(arg("players", "32"));
export const MINUTES = Number(arg("minutes", "30"));
export const SPEED = Number(arg("speed", "1"));
export const SEED = Number(arg("seed", "20261025"));
export const LANE = arg("lane", "faithful") as "faithful" | "legacy";
export const SCENARIO = arg("scenario", "full");
const TAG = arg("tag", `${process.pid}`);
export const KEEP = process.argv.includes("--keep");
/** A/B switch: leave out the `community:<weekId>` key (one document shared by every player). */
export const COMMUNITY = !process.argv.includes("--no-community");
export const OUT = arg(
	"out",
	join(process.env.SOAK_OUT ?? "/tmp/claude-0/soak", `soak-${TAG}`)
);
export const DRAIN_MS = Number(arg("drain", "600")) * 1000;
export const DB_NAME = `hype_test_soak_${TAG}`;
export const DIRECT_URL = `mongodb://127.0.0.1:27017/${DB_NAME}?replicaSet=rs0`;
export const API_PORT = 3900 + (process.pid % 90);
export const PROXY_PORT = 27_100 + (process.pid % 90);
export const SERVER_DIR = join(import.meta.dir, "..", "..");

export const WINDOW_SECONDS = 15;
export const SHOP_LEGACY_ID = 7001;
export const SHOP_PRICE_CENTS = 500;
export const SEED_CREDITS_CENTS = 10_000;
export const QUEST_GOAL = 20_000;
export const CHALLENGE_GOAL = 30_000;
export const CHALLENGE_REWARD_DOLLARS = 5;
export const CONTRACT_KILLS = 40;
export const CONTRACT_DAMAGE = 60_000;
export const CONTRACT_REWARD_DOLLARS = 7;

mkdirSync(OUT, { recursive: true });
export const CLOCK_BASE = realNow();
// Run + drain + an hour of margin on the game clock.
const HORIZON_MS = MINUTES * 60_000 + DRAIN_MS * SPEED + 3_600_000;
export const { offsetMs: CLOCK_OFFSET_MS, region: REGION } = pickClock(
	CLOCK_BASE,
	HORIZON_MS
);
installClock(CLOCK_BASE, SPEED, CLOCK_OFFSET_MS);
export const nowS = () => Math.floor(Date.now() / 1000);
const t0 = nowS();
export const vmin = () => (nowS() - t0) / 60;
export const sleepV = (virtualMs: number) => sleep(virtualMs / SPEED);

export const log = (msg: string) => {
	const line = `[${(realNow() - CLOCK_BASE) / 1000}s v${vmin().toFixed(2)}m] ${msg}`;
	console.log(line);
	appendFileSync(join(OUT, "harness.log"), `${line}\n`);
};

export const { int, rand } = seededRng(SEED);
