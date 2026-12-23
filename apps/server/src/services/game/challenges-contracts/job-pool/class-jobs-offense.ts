// Job pool: jobs for Scout, Soldier and Pyro (#853).
import {
	as,
	type JobSeed,
	job,
	kills,
	ORANGE,
	streaks,
	task,
	using,
} from "./seed-kit";

const SCATTERGUNS = using(
	"tf_weapon_scattergun",
	"tf_weapon_handgun_scout_primary",
	"tf_weapon_soda_popper",
	"tf_weapon_pep_brawler_blaster"
);
const BATS = using(
	"tf_weapon_bat",
	"tf_weapon_bat_fish",
	"tf_weapon_bat_wood",
	"tf_weapon_bat_giftwrap"
);
const ROCKETS = using(
	"tf_weapon_rocketlauncher",
	"tf_weapon_rocketlauncher_directhit",
	"tf_weapon_rocketlauncher_airstrike",
	"tf_weapon_particle_cannon"
);
const FLARES = using("tf_weapon_flaregun", "tf_weapon_flaregun_revenge");
const FLAMES = using(
	"tf_weapon_flamethrower",
	"tf_weapon_rocketlauncher_fireball"
);
const AXES = using(
	"tf_weapon_fireaxe",
	"tf_weapon_breakable_sign",
	"tf_weapon_slap"
);

export const SCOUT_JOBS: readonly JobSeed[] = [
	job(
		"Double Jump Delivery",
		1,
		"They cannot hit what never lands.",
		task("kill_airborne_while", 15, "Get # kills in the air as Scout", {
			parameters: as("scout"),
		}),
		kills(20, "scout")
	),
	job(
		"Batting Practice",
		1,
		"Leave the guns at home and swing for the head.",
		task("kill", 10, "Get # kills with a bat as Scout", {
			parameters: as("scout", BATS),
		})
	),
	job(
		"Fast Break",
		1,
		"Beat everyone to the point and stay there.",
		task("capture_point", 6, "Capture # control points as Scout", {
			parameters: as("scout"),
		}),
		kills(15, "scout")
	),
	job(
		"Point Guard",
		2,
		"Quick hands, good passes, few mistakes.",
		task("kill", 60, "Get # kills with a Scout primary weapon", {
			parameters: as("scout", SCATTERGUNS),
		}),
		task("assist", 20, "Get # assists as Scout", { parameters: as("scout") })
	),
	job(
		"Full Court Press",
		2,
		"Keep the pressure on until they stop coming back.",
		task("damage", 15_000, "Deal # damage as Scout", {
			parameters: as("scout"),
		}),
		streaks(5, 5, "scout")
	),
	job(
		"Grab and Go",
		1,
		"Borrow every medkit on the map and pay for none.",
		task("use_healthkit", 20, "Pick up # health kits as Scout", {
			parameters: as("scout"),
		}),
		kills(20, "scout")
	),
	job(
		"Home Run Derby",
		3,
		"A long season for a short temper.",
		kills(200, "scout"),
		task("kill_crit", 40, "Get # critical hit kills as Scout", {
			parameters: as("scout"),
		}),
		streaks(5, 8, "scout")
	),
];

export const SOLDIER_JOBS: readonly JobSeed[] = [
	job(
		"Market Day",
		1,
		"Land on them before they look up.",
		task("kill_rocketjump", 8, "Get # kills while rocket jumping", {
			parameters: as("soldier"),
		})
	),
	job(
		"Raise the Flag",
		1,
		"A team that hears a bugle hits harder.",
		task("deploy_banner", 5, "Deploy # banners"),
		task("assist", 10, "Get # assists as Soldier", {
			parameters: as("soldier"),
		})
	),
	job(
		"Direct Order",
		1,
		"No splash, no excuses.",
		task("direct_projectile", 15, "Land # direct hits as Soldier", {
			parameters: as("soldier"),
		}),
		kills(15, "soldier")
	),
	job(
		"Artillery Officer",
		2,
		"Soften the front, then walk through it.",
		task("damage", 18_000, "Deal # damage as Soldier", {
			parameters: as("soldier"),
		}),
		task("kill", 50, "Get # kills with a rocket launcher", {
			parameters: as("soldier", ROCKETS),
		})
	),
	job(
		"Flak Duty",
		2,
		"Knock them up, then knock them out.",
		task("kill_airborne", 25, "Kill # airborne enemies as Soldier", {
			parameters: as("soldier"),
		}),
		task("rocket_jump_land", 20, "Land # rocket jumps")
	),
	job(
		"Entrenching Tool",
		1,
		"The shovel was issued for a reason.",
		task("kill", 10, "Get # kills with a Soldier melee weapon", {
			parameters: as("soldier", using("tf_weapon_shovel", "tf_weapon_katana")),
		})
	),
	job(
		"Old Guard",
		3,
		"Hold the ground the way you were never actually trained to.",
		kills(200, "soldier"),
		task("damage", 40_000, "Deal # damage as Soldier", {
			parameters: as("soldier"),
		}),
		streaks(5, 8, "soldier")
	),
];

export const PYRO_JOBS: readonly JobSeed[] = [
	job(
		"Return Postage",
		1,
		"Wrong address. Send it back.",
		task("deflect", 25, "Reflect # projectiles"),
		kills(10, "pyro")
	),
	job(
		"Slow Burn",
		1,
		"Light the match and let time do the rest.",
		task("ignite", 50, "Set # enemies on fire as Pyro", {
			parameters: as("pyro"),
		})
	),
	job(
		"Fire Drill",
		1,
		"For once, you are the one putting it out.",
		task("extinguish", 8, "Extinguish # teammates"),
		kills(15, "pyro")
	),
	job(
		"Chop Shop",
		1,
		"Some repairs only need an axe.",
		task("kill", 10, "Get # kills with a Pyro melee weapon", {
			parameters: as("pyro", AXES),
		})
	),
	job(
		"Signal Fire",
		2,
		"Someone out there will see it. Briefly.",
		task("kill", 25, "Get # kills with a flare gun", {
			parameters: as("pyro", FLARES),
		}),
		task("ignite", 60, "Set # enemies on fire as Pyro", {
			parameters: as("pyro"),
		})
	),
	job(
		"Spy Season",
		2,
		"Check everyone. Then check them again.",
		task("kill", 15, "Kill # Spies as Pyro", {
			parameters: as("pyro", "spy!ENEMY"),
		}),
		task("kill", 40, "Get # kills with a flamethrower", {
			parameters: as("pyro", FLAMES),
		})
	),
	job(
		"Four Alarm",
		3,
		"The whole block is burning and the shift is not over.",
		kills(200, "pyro"),
		task("ignite", 200, "Set # enemies on fire as Pyro", {
			parameters: as("pyro"),
		}),
		task("win_round", 8, "Win # rounds on Orange maps as Pyro", {
			map: ORANGE,
			parameters: as("pyro"),
		})
	),
];
