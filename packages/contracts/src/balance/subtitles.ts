// The subtitles of the Machine Attacks maps as their files have them (#1706).
// The texts are long, so only what shows or saves subtitles imports this module,
// on a page as its own chunk.
import { addBase } from "./base";
import { SUBTITLES } from "./base/ma-subtitles";
import { type BalanceWeapon, LINE_TEXT } from "./lists";

/** mvm_ma_ep10b_3_v3: episode 10b. */
const EPISODE = /_ep([0-9a-z]+)_/u;

const episodeOf = (map: string): string => EPISODE.exec(map)?.[1] ?? map;

/** The episode of a line: "10b" of "10b/t_1_1_97941". */
export const lineEpisode = (id: string): string => id.split("/")[0] ?? "";

/** Every episode that has subtitles, in the order of the story. */
export const EPISODES: readonly string[] =
	Object.keys(SUBTITLES).map(episodeOf);

// The id has the episode and not the map: votes and changes stay with a line
// when the map gets a new version.
const lines = (): BalanceWeapon[] =>
	Object.entries(SUBTITLES).flatMap(([map, texts]) => {
		const episode = episodeOf(map);
		return Object.entries(texts).map(([key, value], i) => ({
			attributes: [{ name: LINE_TEXT, value }],
			id: `${episode}/${key}`,
			keys: [`${map}/${key}`],
			name: `Episode ${episode}, line ${i + 1}`,
		}));
	});

let loaded = false;

/** Makes the list "ma-subtitles" known to `balanceBase`. */
export function loadSubtitles(): void {
	if (!loaded) {
		addBase("ma-subtitles", lines());
		loaded = true;
	}
}
