// Job pool: jobs for Medic, Sniper and Spy (#853).
import {
	as,
	BACKSTAB,
	HEADSHOT,
	type JobSeed,
	job,
	kills,
	streaks,
	task,
	using,
} from "./seed-kit";

const SYRINGES = using("tf_weapon_syringegun_medic", "tf_weapon_crossbow");
const SAWS = using("tf_weapon_bonesaw");
const BOWS = using("tf_weapon_compound_bow");
const SMGS = using("tf_weapon_smg", "tf_weapon_charged_smg");
const MACHETES = using("tf_weapon_club");
const REVOLVERS = using("tf_weapon_revolver");
const KNIVES = using("tf_weapon_knife");

export const MEDIC_JOBS: readonly JobSeed[] = [
	job(
		"On Call",
		1,
		"Somebody is always yelling for you. Go.",
		task("heal", 8000, "Heal # health as Medic", {
			parameters: as("medic"),
		})
	),
	job(
		"Overtime Shift",
		2,
		"The clinic closes when the fighting does.",
		task("heal", 25_000, "Heal # health as Medic", {
			parameters: as("medic"),
		}),
		task("assist", 30, "Get # assists as Medic", {
			parameters: as("medic"),
		})
	),
	job(
		"Bedside Manner",
		1,
		"Stay close and keep smiling.",
		task("assist", 20, "Get # assists as Medic", {
			parameters: as("medic"),
		}),
		task("heal", 4000, "Heal # health as Medic", {
			parameters: as("medic"),
		})
	),
	job(
		"Bone Setter",
		1,
		"The first cut is free.",
		task("kill", 8, "Get # kills with a bonesaw", {
			parameters: as("medic", SAWS),
		})
	),
	job(
		"Full Charge",
		2,
		"Save it, build it, spend it at the right second.",
		task("deploy_ubercharge", 12, "Deploy # ÜberCharges"),
		task("win_round", 4, "Win # rounds as Medic", {
			parameters: as("medic"),
		})
	),
	job(
		"Field Surgeon",
		1,
		"Do no harm. Mostly.",
		task("kill", 10, "Get # kills with a syringe gun or crossbow", {
			parameters: as("medic", SYRINGES),
		}),
		task("deploy_ubercharge", 3, "Deploy # ÜberCharges")
	),
	job(
		"Miracle Worker",
		3,
		"Nobody died on your watch. Almost nobody.",
		task("heal", 60_000, "Heal # health as Medic", {
			parameters: as("medic"),
		}),
		task("deploy_ubercharge", 25, "Deploy # ÜberCharges"),
		task("assist", 80, "Get # assists as Medic", {
			parameters: as("medic"),
		})
	),
];

export const SNIPER_JOBS: readonly JobSeed[] = [
	job(
		"Eyes Up",
		1,
		"Aim a little higher than you think.",
		task("kill", 12, "Get # headshot kills as Sniper", {
			parameters: as("sniper", HEADSHOT),
		})
	),
	job(
		"Long Lens",
		2,
		"Patience, a good angle and a steady breath.",
		task("headshot_damage", 8000, "Deal # headshot damage as Sniper", {
			parameters: as("sniper"),
		}),
		kills(50, "sniper")
	),
	job(
		"Quiet Perch",
		1,
		"An arrow makes no promises and no noise.",
		task("kill", 12, "Get # kills with a bow", {
			parameters: as("sniper", BOWS),
		})
	),
	job(
		"Machete Season",
		1,
		"Sometimes they come all the way to you.",
		task("kill", 8, "Get # kills with a Sniper melee weapon", {
			parameters: as("sniper", MACHETES),
		})
	),
	job(
		"Duck Hunt",
		1,
		"Wait for them to jump. They always jump.",
		task("kill_airborne", 8, "Kill # airborne enemies as Sniper", {
			parameters: as("sniper"),
		}),
		kills(15, "sniper")
	),
	job(
		"Counter Sniper",
		2,
		"Only one of you keeps the window.",
		task("kill", 20, "Kill # Snipers as Sniper", {
			parameters: as("sniper", "sniper!ENEMY"),
		}),
		task("kill", 12, "Get # kills with an SMG", {
			parameters: as("sniper", SMGS),
		})
	),
	job(
		"Ace Marksman",
		3,
		"The kind of numbers people ask you to prove.",
		task("kill", 120, "Get # headshot kills as Sniper", {
			parameters: as("sniper", HEADSHOT),
		}),
		kills(200, "sniper"),
		streaks(5, 6, "sniper")
	),
];

export const SPY_JOBS: readonly JobSeed[] = [
	job(
		"Sharp Tailoring",
		1,
		"Measure once, cut once.",
		task("kill", 10, "Get # backstabs", {
			parameters: as("spy", BACKSTAB),
		})
	),
	job(
		"Blackout",
		1,
		"Lights off, sentries off, everyone panics.",
		task("sap_building", 12, "Sap # buildings"),
		kills(8, "spy")
	),
	job(
		"Six Shooter",
		1,
		"When the disguise stops working, improvise.",
		task("kill", 15, "Get # kills with a revolver", {
			parameters: as("spy", REVOLVERS),
		})
	),
	job(
		"Quiet Quitting",
		2,
		"In, out, nobody files a report.",
		task("kill", 40, "Get # kills with a knife", {
			parameters: as("spy", KNIVES),
		}),
		streaks(5, 3, "spy")
	),
	job(
		"Office Politics",
		2,
		"Take out the ones who hold the place together.",
		task("kill", 12, "Kill # Medics as Spy", {
			parameters: as("spy", "medic!ENEMY"),
		}),
		task("kill", 12, "Kill # Engineers as Spy", {
			parameters: as("spy", "engineer!ENEMY"),
		})
	),
	job(
		"Smoke Break",
		1,
		"Lean on the point like you belong there.",
		task("capture_point", 5, "Capture # control points as Spy", {
			parameters: as("spy"),
		}),
		kills(12, "spy")
	),
	job(
		"Double Agent",
		3,
		"Both teams think you work for them.",
		task("kill", 100, "Get # backstabs", {
			parameters: as("spy", BACKSTAB),
		}),
		task("sap_building", 60, "Sap # buildings"),
		kills(150, "spy")
	),
];
