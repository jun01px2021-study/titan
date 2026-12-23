// Job pool: jobs for the modes Titan's servers run outside MvM: control
// points, the Orange maps, payload, flags and boss maps, plus jobs for players
// who switch class (#853).
import {
	as,
	BOSS_MAPS,
	type JobClass,
	type JobSeed,
	job,
	kills,
	ORANGE,
	streaks,
	task,
} from "./seed-kit";

const ALL_CLASSES: readonly JobClass[] = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
];
const onOrange = { map: ORANGE };
const onBossMaps = { map: BOSS_MAPS };

export const OBJECTIVE_JOBS: readonly JobSeed[] = [
	job(
		"Point Taken",
		1,
		"Say it politely, then take it anyway.",
		task("capture_point", 8, "Capture # control points")
	),
	job(
		"Land Grab",
		2,
		"The map is for sale and you brought the whole team.",
		task("capture_point", 25, "Capture # control points"),
		task("win_round", 8, "Win # rounds")
	),
	job(
		"Contested Ground",
		1,
		"Stand on it. Argue later.",
		task("kill_capper", 12, "Kill # enemies on the objective"),
		task("capture_block", 3, "Block # captures")
	),
	job(
		"Last Stand",
		2,
		"This far and no further.",
		task("capture_block", 12, "Block # captures"),
		task("kill_capper", 30, "Kill # enemies on the objective")
	),
	job(
		"Winning Streak",
		2,
		"It is only luck if it happens once.",
		task("win_round", 15, "Win # rounds")
	),
	job(
		"Regular Customer",
		1,
		"Same seat, same order, different bruises.",
		task("play_round", 8, "Play # rounds")
	),
	job(
		"Last Mile",
		1,
		"The cart will not push itself.",
		task("escort_score", 10, "Score # points escorting the payload")
	),
	job(
		"Express Freight",
		2,
		"Signed for, on time, slightly on fire.",
		task("escort_score", 30, "Score # points escorting the payload"),
		task("kill", 40, "Get # kills")
	),
	job(
		"Briefcase Run",
		1,
		"Nobody asks what is inside.",
		task("capture_flag", 3, "Capture the flag with your team # times")
	),
	job(
		"Top of the Board",
		2,
		"Third place is still on the podium.",
		task("top_damage", 5, "Finish # rounds in the top three for damage")
	),
	job(
		"Clocking In",
		1,
		"Show up. That is half the job.",
		task("play_time", 60, "Play for # minutes")
	),
	job(
		"Night Owl",
		2,
		"The coffee is cold and the server is still warm.",
		task("play_time", 180, "Play for # minutes"),
		task("play_round", 10, "Play # rounds")
	),
	job(
		"Giant Killer",
		1,
		"One of them, all of you. Fair enough.",
		task("damage", 8000, "Deal # damage on boss maps", onBossMaps)
	),
	job(
		"Outlast the Boss",
		2,
		"Heroes get statues. Survivors get paid.",
		task("win_round", 5, "Win # rounds on boss maps", onBossMaps),
		task("damage", 15_000, "Deal # damage on boss maps", onBossMaps)
	),
];

export const ORANGE_JOBS: readonly JobSeed[] = [
	job(
		"Orange Crush",
		1,
		"Squeeze until they give up the point.",
		task("kill", 35, "Get # kills on Orange maps", onOrange)
	),
	job(
		"Fresh Squeezed",
		1,
		"Best served right after the whistle.",
		task("play_round", 4, "Play # rounds on Orange maps", onOrange),
		task("kill", 20, "Get # kills on Orange maps", onOrange)
	),
	job(
		"Vitamin C",
		1,
		"C is for capture.",
		task(
			"capture_point",
			8,
			"Capture # control points on Orange maps",
			onOrange
		)
	),
	job(
		"Peel Out",
		2,
		"Fast hands on slippery ground.",
		task(
			"kill_airborne",
			25,
			"Kill # airborne enemies on Orange maps",
			onOrange
		),
		task("assist", 25, "Get # assists on Orange maps", onOrange)
	),
	job(
		"Pulp Fiction",
		2,
		"A short story with a lot of explosions.",
		task("damage", 20_000, "Deal # damage on Orange maps", onOrange),
		task("win_round", 5, "Win # rounds on Orange maps", onOrange)
	),
	job(
		"Orange Marathon",
		3,
		"Everyone else went home hours ago.",
		task("kill", 250, "Get # kills on Orange maps", onOrange),
		task(
			"capture_point",
			30,
			"Capture # control points on Orange maps",
			onOrange
		),
		task("win_round", 12, "Win # rounds on Orange maps", onOrange)
	),
];

export const ALL_ROUND_JOBS: readonly JobSeed[] = [
	job(
		"Full Roster",
		3,
		"Nine hats, one head.",
		...ALL_CLASSES.map((cls) => kills(20, cls))
	),
	job(
		"Offense Day",
		2,
		"The front door is always open if you kick it.",
		kills(25, "scout"),
		kills(25, "soldier"),
		kills(25, "pyro")
	),
	job(
		"Defense Day",
		2,
		"Dig in and make them pay for every step.",
		kills(25, "demoman"),
		kills(25, "heavy"),
		kills(25, "engineer")
	),
	job(
		"Support Day",
		2,
		"Someone has to do the clever work.",
		task("heal", 8000, "Heal # health as Medic", {
			parameters: as("medic"),
		}),
		kills(25, "sniper"),
		kills(20, "spy")
	),
	job(
		"Air Show",
		1,
		"Tickets are free. Landings are extra.",
		task("kill_airborne", 12, "Kill # airborne enemies")
	),
	job(
		"Lucky Shots",
		1,
		"You will call it skill. Go ahead.",
		task("kill_crit", 20, "Get # critical hit kills")
	),
	job(
		"Small Change",
		1,
		"Little hits add up.",
		task("kill_minicrit", 10, "Get # mini-crit kills"),
		task("assist", 10, "Get # assists")
	),
	job(
		"Scrap Merchant",
		1,
		"If it beeps, break it.",
		task("destroy_building", 15, "Destroy # buildings")
	),
	job(
		"Supply and Demand",
		1,
		"You demand it, the floor supplies it.",
		task("use_ammopack", 25, "Pick up # ammo packs"),
		task("use_healthkit", 15, "Pick up # health kits")
	),
	job("Killing Spree", 1, "Five in a row, then do it again.", streaks(4, 5)),
	job(
		"Rampage",
		3,
		"The announcer is going to need a glass of water.",
		streaks(10, 10),
		task("kill", 250, "Get # kills")
	),
	job(
		"Bare Minimum",
		1,
		"Nobody said you had to enjoy it.",
		task("kill", 25, "Get # kills")
	),
	job(
		"Team Player",
		2,
		"Share the work, share the credit.",
		task("assist", 50, "Get # assists"),
		task("win_round", 5, "Win # rounds")
	),
	job(
		"Grudge Match",
		1,
		"They know your name now.",
		task("dominate", 3, "Dominate # enemies")
	),
];

export const SUPPORT_JOBS: readonly JobSeed[] = [
	job(
		"First Aid",
		1,
		"A bandage in one hand, a wrench in the other.",
		task("heal", 5000, "Heal # health"),
		task("assist", 10, "Get # assists")
	),
	job(
		"Bus Driver",
		2,
		"Exact change only.",
		task("teleport", 60, "Teleport teammates # times"),
		task("assist", 20, "Get # assists as Engineer", {
			parameters: as("engineer"),
		})
	),
	job(
		"Bodyguard",
		2,
		"Stay between them and whoever is paying.",
		task("deploy_ubercharge", 8, "Deploy # ÜberCharges"),
		task("absorb_damage", 10_000, "Take # damage")
	),
	job(
		"Fire Marshal",
		2,
		"No running, no smoking, no exceptions.",
		task("extinguish", 25, "Extinguish # teammates"),
		task("deflect", 40, "Reflect # projectiles")
	),
	job(
		"Repair Bill",
		1,
		"Parts are cheap. Your time is not.",
		task("heal_building", 6000, "Repair # building health")
	),
	job(
		"Helping Hand",
		1,
		"You do the work, they get the kill.",
		task("assist", 25, "Get # assists")
	),
	job(
		"Safe Hands",
		3,
		"The team wins, and somehow it is always you holding it together.",
		task("heal", 40_000, "Heal # health"),
		task("assist", 120, "Get # assists"),
		task("win_round", 10, "Win # rounds")
	),
];
