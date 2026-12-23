// The guild contracts (#853): goals a whole guild works on, never offered on
// the job board. A guild that picks one for the week fills its bar with every
// member's finished run (services/guilds/contract-bars.ts), so each goal is a
// week of play for one member and names nothing the job pool asks for in the
// same size (scripts/game/job-pool.test.ts checks every goal).
import {
	as,
	type JobSeed,
	job,
	kills,
	MACHINE_ATTACKS,
	MVM,
	ORANGE,
	ROBOTS,
	task,
} from "./seed-kit";

const FILLS = "Each member who finishes it fills the guild's bar.";

const guildJob = (
	name: string,
	line: string,
	...tasks: JobSeed["tasks"]
): JobSeed => job(name, 4, `${line} ${FILLS}`, ...tasks);

export const GUILD_JOBS: readonly JobSeed[] = [
	guildJob(
		"War Council",
		"The table is set and every seat has a target.",
		task("kill", 400, "Get # kills"),
		task("win_round", 20, "Win # rounds")
	),
	guildJob(
		"Siege Works",
		"Walls, wires and everything behind them.",
		task("destroy_building", 80, "Destroy # buildings"),
		task("capture_point", 40, "Capture # control points")
	),
	guildJob(
		"Banner Call",
		"One horn, and the whole guild moves.",
		task("deploy_banner", 25, "Deploy # banners"),
		task("assist", 150, "Get # assists")
	),
	guildJob(
		"Supply Lines",
		"An army marches on whatever you leave at the doors.",
		task("teleport", 150, "Teleport teammates # times"),
		task("heal_building", 25_000, "Repair # building health")
	),
	guildJob(
		"Shield Wall",
		"Shoulder to shoulder, nobody steps back.",
		task("capture_block", 40, "Block # captures"),
		task("absorb_damage", 80_000, "Take # damage")
	),
	guildJob(
		"Robot Reckoning",
		"The guild against the factory floor.",
		task("kill", 2000, "Destroy # robots", { map: MVM, parameters: ROBOTS })
	),
	guildJob(
		"Night Watch",
		"Somebody from the guild is always awake.",
		task("play_time", 600, "Play for # minutes")
	),
	guildJob(
		"Machine War",
		"See Machine Attacks through, together.",
		task("play_wave", 50, "Finish # waves in Machine Attacks", {
			map: MACHINE_ATTACKS,
		}),
		task("kill", 1200, "Destroy # robots in Machine Attacks", {
			map: MACHINE_ATTACKS,
			parameters: ROBOTS,
		})
	),
	guildJob(
		"Tour Together",
		"Fill the server with your own tag.",
		task("play_wave", 40, "Finish # waves", { map: MVM }),
		task("collect_money", 30_000, "Collect $# in Mann vs. Machine", {
			map: MVM,
		})
	),
	guildJob(
		"Class Reunion",
		"Every trade in the guild gets a turn.",
		kills(75, "scout"),
		kills(75, "soldier"),
		kills(75, "pyro"),
		kills(75, "demoman"),
		kills(75, "heavy")
	),
	guildJob(
		"Air Superiority",
		"The sky belongs to the guild this week.",
		task("kill_airborne", 120, "Kill # airborne enemies"),
		task("kill_airborne_while", 60, "Get # kills in the air")
	),
	guildJob(
		"The Orange Campaign",
		"Plant the flag on every Orange map.",
		task("capture_point", 60, "Capture # control points on Orange maps", {
			map: ORANGE,
		}),
		task("win_round", 25, "Win # rounds on Orange maps", { map: ORANGE })
	),
	guildJob(
		"Medical Corps",
		"The guild looks after its own.",
		task("heal", 150_000, "Heal # health"),
		task("deploy_ubercharge", 50, "Deploy # ÜberCharges")
	),
	guildJob(
		"Artillery Park",
		"Line up the big guns and keep them fed.",
		task("damage", 120_000, "Deal # damage"),
		task("direct_projectile", 100, "Land # direct hits")
	),
	guildJob(
		"Headhunters' Hall",
		"Room on the wall for a few more.",
		task("dominate", 25, "Dominate # enemies"),
		task("kill_crit", 120, "Get # critical hit kills")
	),
	guildJob(
		"The Long Ledger",
		"The guild remembers who owes it.",
		task("kill_capper", 120, "Kill # enemies on the objective"),
		task("assist", 200, "Get # assists")
	),
	guildJob(
		"Quartermasters",
		"Nobody in this guild runs dry.",
		task("use_ammopack", 150, "Pick up # ammo packs"),
		task("use_healthkit", 100, "Pick up # health kits")
	),
	guildJob(
		"Iron Discipline",
		"Ten kills a life, over and over.",
		task("kill", 20, "Go on a 10-kill streak in one life # times", {
			parameters: "onelife;9",
		})
	),
	guildJob(
		"Shadow Office",
		"The part of the guild nobody introduces.",
		task("kill", 120, "Get # backstabs", {
			parameters: as("spy", "killtype;2"),
		}),
		task("sap_building", 100, "Sap # buildings")
	),
	guildJob(
		"Victory Parade",
		"Win enough and they will close the street for you.",
		task("win_round", 40, "Win # rounds"),
		task("top_damage", 15, "Finish # rounds in the top three for damage")
	),
];
