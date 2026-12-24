// The Hellburg challenge pack (#1856): the goals of mvm_hellburg_nor_default,
// one long wave of giants, bosses and tanks. Names and texts here must match
// game/custom/mvm/challenges/mvm_hellburg.cfg; mvm-challenges.test.ts checks
// that, and every robot name and count against the mission file.
import type { MvmChallengeMission } from "./mvm-challenges";

export const HELLBURG_MISSIONS = {
	nor_default: {
		challenges: {
			fallen_kings: {
				desc: "Destroy King Of War, King Of Regrowth and King Of Survival.",
				name: "Fallen Kings",
			},
			giants_of_the_pit: {
				desc: "Destroy 250 giants in one try. A lost wave starts the count again.",
				name: "Giants of the Pit",
			},
			godkiller: {
				desc: "Destroy God Of Gods, God Of War and God Of The UnderWorld.",
				name: "Godkiller",
			},
			head_hunter: {
				desc: "Destroy The Headless Knight From Hell.",
				name: "Head Hunter",
				normal: true,
			},
			not_even_death: {
				desc: "Win the mission without losing the wave once.",
				name: "Not Even Death",
				win: true,
			},
			out_of_hell: { desc: "Win the mission.", name: "Out of Hell", win: true },
			tank_graveyard: {
				desc: "Destroy 10 tanks.",
				name: "Tank Graveyard",
				normal: true,
			},
			welcome: {
				desc: "Destroy 300 robots as a team.",
				name: "Welcome to Hell",
				normal: true,
			},
		},
		maps: ["mvm_hellburg"],
		name: "Hellburg",
		popfile: "nor_default",
	},
} satisfies Record<string, MvmChallengeMission>;
