// What a playlist of the Play lobby (titantf/titan#994) is called and its key,
// so the website and the server group the same servers under the same name.

/** Machine Attacks servers have no name of their own. */
export const MACHINE_ATTACKS = "Machine Attacks";

const COPY_NUMBER = /\s*#\d+$/u;
const REGION_TAG = /^\[[^\]]+\]\s*/u;
const NOT_PLAIN = /[^a-z0-9]+/g;
const OUTER_DASH = /^-|-$/g;

/** "[HK] MvM x1000 #2" is one of the "MvM x1000" servers. */
export const playlistOwnName = (hostname: string): string =>
	hostname.replace(REGION_TAG, "").replace(COPY_NUMBER, "").trim();

/** "MvM x1000" -> "mvm-x1000". */
export const playlistKey = (name: string): string =>
	name.toLowerCase().replace(NOT_PLAIN, "-").replace(OUTER_DASH, "");
