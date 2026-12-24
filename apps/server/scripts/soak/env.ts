// The test environment, set before the database and contract packages load:
// they read process.env once, so everything else takes them from here.
import { DIRECT_URL } from "./options";

/* ------------------------------- env + imports ------------------------------ */

export const TEST_ENV: Record<string, string> = {
	BETTER_AUTH_SECRET: "soak-only-secret-for-the-game-api-0123456789",
	BETTER_AUTH_URL: "http://localhost:3001",
	CORS_ORIGIN: "http://localhost:3001",
	POLAR_SUCCESS_URL: "http://localhost:3001/success",
};
for (const [k, v] of Object.entries(TEST_ENV)) {
	process.env[k] ??= v;
}
process.env.DATABASE_URL = DIRECT_URL;
process.env.NODE_ENV = "test";
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

export const db = await import("@hype/db");
export const { mongoose } = db;
export const { credit } = await import("@hype/db/lib/wallet");
export const { ensureIndexes } = await import("@hype/db/lib/indexes");
const contract = await import("@hype/game-contract");
export const { ECONOMY_XP_BASE, QUESTS } = contract;
export const { gemsPerDrop, luckyPerCoin, TIME_RATES } = await import(
	"../../src/services/game/economy/boosts"
);
export type Oid = InstanceType<typeof mongoose.Types.ObjectId>;
