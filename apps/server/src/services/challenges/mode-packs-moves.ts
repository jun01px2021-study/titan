// The campaigns of the modes that are about moving, building and party games
// (titantf/titan#1977). The list of all campaigns is in ./mode-packs-data.ts.
// Data only, like that file.
import {
	type Goal,
	inOneRound,
	type ModePack,
	modePack,
} from "./mode-pack-steps";

/** On the maps whose name holds `pattern`, whatever their version. */
const onMap = (pattern: string): Goal["rule"] => ({
	maps: { any: [{ caseSensitive: false, match: "contains", pattern }] },
});

export const MOVE_MODE_PACKS: readonly ModePack[] = [
	modePack({
		about: "Knock the other team off the platforms of Smash Fortress.",
		goals: [
			{
				description: "Play 20 rounds of Smash Fortress.",
				module: "play_round",
				name: "New Challenger",
				points: 20,
				slug: "rounds",
			},
			{
				description: "Win 3 rounds of Smash Fortress as Scout, Spy or Sniper.",
				module: "win_round",
				name: "Light on Your Feet",
				points: 3,
				rule: { self: { classes: ["scout", "spy", "sniper"] } },
				slug: "light",
			},
			{
				description:
					"Win 3 rounds of Smash Fortress as Heavy, Soldier or Demoman.",
				module: "win_round",
				name: "Super Heavyweight",
				points: 3,
				rule: { self: { classes: ["heavy", "soldier", "demoman"] } },
				slug: "heavy",
			},
			{
				description:
					"Win 3 rounds of Smash Fortress as Medic, Engineer or Pyro.",
				module: "win_round",
				name: "Odd One In",
				points: 3,
				rule: { self: { classes: ["medic", "engineer", "pyro"] } },
				slug: "odd",
			},
			{
				description: "Win 15 rounds of Smash Fortress.",
				module: "win_round",
				name: "Final Smash",
				points: 15,
				slug: "win",
			},
		],
		id: "smash-fortress",
		mapPrefix: "sb_",
		pictureMap: "sb_fortblastpro_final1",
		title: { color: "#E8703A", text: "Smash Champion" },
	}),
	modePack({
		about: "Build your fort, hold it, and tear down the one across the map.",
		goals: [
			{
				description: "Play 15 rounds of Fort Wars.",
				module: "play_round",
				name: "Lay the Foundation",
				points: 15,
				slug: "rounds",
			},
			{
				description: "Destroy 25 buildings in Fort Wars.",
				module: "destroy_building",
				name: "Demolition Permit",
				points: 25,
				slug: "destroy",
			},
			{
				description: "Get 150 kills in Fort Wars.",
				module: "kill",
				name: "Over the Wall",
				points: 150,
				slug: "kill",
			},
			{
				description: "Get 10 kills in one round of Fort Wars, 5 times.",
				module: "kill",
				name: "Siege Engine",
				points: 5,
				rule: inOneRound(10),
				slug: "ten-in-a-round",
			},
			{
				description: "Win 10 rounds of Fort Wars.",
				module: "win_round",
				name: "King of the Castle",
				points: 10,
				slug: "win",
			},
		],
		id: "fort-wars",
		mapPrefix: "fw_",
		pictureMap: "fw_enclosure",
		title: { color: "#A8763E", text: "Fort Builder" },
	}),
	modePack({
		about: "Put the guns down for a game of pool, beer pong or pipe ball.",
		goals: [
			{
				description: "Win 3 rounds on a Billiards map.",
				module: "win_round",
				name: "Eight Ball",
				points: 3,
				rule: onMap("billiards"),
				slug: "billiards",
			},
			{
				description: "Win 3 rounds on a Beer Pong map.",
				module: "win_round",
				name: "Last Cup",
				points: 3,
				rule: onMap("beerpong"),
				slug: "beerpong",
			},
			{
				description: "Win 3 rounds on a Pipe Ball map.",
				module: "win_round",
				name: "Down the Pipe",
				points: 3,
				rule: onMap("pipeball"),
				slug: "pipeball",
			},
			{
				description: "Win 15 rounds of Minigames.",
				module: "win_round",
				name: "Life of the Party",
				points: 15,
				slug: "win",
			},
			{
				description: "Play 2 hours of Minigames.",
				module: "play_time",
				name: "One for the Road",
				points: 120,
				slug: "play",
			},
		],
		id: "minigames",
		pictureMap: "billiards",
		title: { color: "#3FA36B", text: "Party Animal" },
	}),
];
