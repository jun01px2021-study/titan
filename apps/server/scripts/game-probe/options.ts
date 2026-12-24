// The options of one probe run. Refuses a database that is not a test one.
import { join } from "node:path";

/* ----------------------------------- args ------------------------------------ */

const argv = process.argv.slice(2);
const arg = (name: string) => {
	const i = argv.indexOf(`--${name}`);
	return i >= 0 ? argv[i + 1] : undefined;
};
export const SEED = Number(arg("seed") ?? Date.now() % 1_000_000);
export const ROUNDS = Number(arg("rounds") ?? 40);
export const ONLY = arg("only")?.split(",") ?? null;
export const KEEP = argv.includes("--keep");
export const PORT = Number(arg("port") ?? 3471);
export const OUT = arg("out");
export const DB_URL =
	process.env.PROBE_DATABASE_URL ??
	"mongodb://127.0.0.1:27017/hype_test_game_probe?replicaSet=rs0";
export const SERVER_DIR = join(import.meta.dir, "..", "..");
export const REPO = join(SERVER_DIR, "..", "..");
export const BASE = "/api/game/v1";

if (!/test/i.test(new URL(DB_URL).pathname)) {
	throw new Error("PROBE_DATABASE_URL must name a *test* database");
}
