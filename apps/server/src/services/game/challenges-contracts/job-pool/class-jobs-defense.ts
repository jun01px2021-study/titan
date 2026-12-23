// Job pool: jobs for Demoman, Heavy and Engineer (#853).
import { as, type JobSeed, job, kills, streaks, task, using } from "./seed-kit";

const LAUNCHERS = using("tf_weapon_grenadelauncher", "tf_weapon_cannon");
const STICKIES = using("tf_weapon_pipebomblauncher");
const BLADES = using(
	"tf_weapon_sword",
	"tf_weapon_katana",
	"tf_weapon_bottle",
	"tf_weapon_stickbomb"
);
const MINIGUNS = using("tf_weapon_minigun");
const FISTS = using("tf_weapon_fists");
const ENGINEER_GUNS = using(
	"tf_weapon_shotgun_primary",
	"tf_weapon_sentry_revenge",
	"tf_weapon_shotgun_building_rescue",
	"tf_weapon_drg_pomson"
);
const WRENCHES = using("tf_weapon_wrench", "tf_weapon_robot_arm");

export const DEMOMAN_JOBS: readonly JobSeed[] = [
	job(
		"Short Fuse",
		1,
		"Roll one around the corner and listen.",
		task("kill", 20, "Get # kills with a grenade launcher", {
			parameters: as("demoman", LAUNCHERS),
		})
	),
	job(
		"Carpet Bomber",
		2,
		"Cover the floor. All of it.",
		task("kill", 60, "Get # kills with stickybombs", {
			parameters: as("demoman", STICKIES),
		}),
		task("damage", 12_000, "Deal # damage as Demoman", {
			parameters: as("demoman"),
		})
	),
	job(
		"Highland Fling",
		1,
		"Bring a sword to an argument.",
		task("kill", 12, "Get # kills with a Demoman melee weapon", {
			parameters: as("demoman", BLADES),
		})
	),
	job(
		"Wrecking Crew",
		1,
		"They built it. You unbuild it.",
		task("destroy_building", 10, "Destroy # buildings as Demoman", {
			parameters: as("demoman"),
		}),
		kills(15, "demoman")
	),
	job(
		"Sticky Floor",
		2,
		"Nobody walks across your point for free.",
		task("kill_capper", 15, "Kill # enemies on the objective as Demoman", {
			parameters: as("demoman"),
		}),
		kills(60, "demoman")
	),
	job(
		"Leap of Faith",
		1,
		"Your knees will complain tomorrow.",
		task("sticky_jump_land", 12, "Land # sticky jumps"),
		task("kill_airborne_while", 5, "Get # kills in the air as Demoman", {
			parameters: as("demoman"),
		})
	),
	job(
		"Last Round",
		3,
		"One more, then home. That was three hours ago.",
		kills(200, "demoman"),
		task("damage", 40_000, "Deal # damage as Demoman", {
			parameters: as("demoman"),
		}),
		streaks(5, 8, "demoman")
	),
];

export const HEAVY_JOBS: readonly JobSeed[] = [
	job(
		"Main Course",
		1,
		"Served hot, and by the hundred.",
		task("kill", 30, "Get # kills with a minigun", {
			parameters: as("heavy", MINIGUNS),
		})
	),
	job(
		"Knuckle Sandwich",
		1,
		"The gun is resting. The hands are not.",
		task("kill", 8, "Get # kills with your fists", {
			parameters: as("heavy", FISTS),
		})
	),
	job(
		"Meat Shield",
		1,
		"Stand in front. That is the whole plan.",
		task("absorb_damage", 10_000, "Take # damage as Heavy", {
			parameters: as("heavy"),
		}),
		kills(15, "heavy")
	),
	job(
		"Moving Wall",
		2,
		"Slow, loud, and impossible to walk around.",
		task("capture_point", 12, "Capture # control points as Heavy", {
			parameters: as("heavy"),
		}),
		task("damage", 15_000, "Deal # damage as Heavy", {
			parameters: as("heavy"),
		})
	),
	job(
		"Lunch Break",
		1,
		"Eat well between fights.",
		task("use_healthkit", 15, "Pick up # health kits as Heavy", {
			parameters: as("heavy"),
		}),
		kills(20, "heavy")
	),
	job(
		"Heavy Traffic",
		2,
		"They keep coming down the same hallway. Good.",
		streaks(6, 6, "heavy"),
		kills(60, "heavy")
	),
	job(
		"Iron Curtain Call",
		3,
		"The stage is yours until the barrel cools.",
		kills(220, "heavy"),
		task("absorb_damage", 40_000, "Take # damage as Heavy", {
			parameters: as("heavy"),
		}),
		streaks(4, 10, "heavy")
	),
];

export const ENGINEER_JOBS: readonly JobSeed[] = [
	job(
		"Union Shift",
		1,
		"Let the sentry do the shouting.",
		task("kill_sentry", 20, "Get # sentry kills")
	),
	job(
		"Spanner in the Works",
		1,
		"Percussive maintenance, applied to people.",
		task("kill", 8, "Get # kills with a wrench", {
			parameters: as("engineer", WRENCHES),
		})
	),
	job(
		"Commuter Line",
		1,
		"The next teleporter leaves in five seconds.",
		task("teleport", 30, "Teleport teammates # times")
	),
	job(
		"Maintenance Crew",
		1,
		"If it is still standing, thank the wrench.",
		task("heal_building", 4000, "Repair # building health"),
		task("kill_sentry", 8, "Get # sentry kills")
	),
	job(
		"Nest Builder",
		2,
		"Pick a corner. Make it everybody's problem.",
		task("kill_sentry", 60, "Get # sentry kills"),
		task("heal_building", 6000, "Repair # building health")
	),
	job(
		"Buckshot Rodeo",
		2,
		"Step out from behind the nest once in a while.",
		task("kill", 30, "Get # kills with an Engineer shotgun", {
			parameters: as("engineer", ENGINEER_GUNS),
		}),
		task("assist", 20, "Get # assists as Engineer", {
			parameters: as("engineer"),
		})
	),
	job(
		"Foreman",
		3,
		"The site runs on time because you say so.",
		task("kill_sentry", 150, "Get # sentry kills"),
		task("teleport", 80, "Teleport teammates # times"),
		task("heal_building", 15_000, "Repair # building health")
	),
];
