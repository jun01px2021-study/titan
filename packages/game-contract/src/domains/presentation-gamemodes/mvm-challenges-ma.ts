// Machine Attacks challenges (#934), ep1 to ep16b. Detection lives in
// game/custom/mvm/challenges/<map>.cfg; names here must match the configs.
import type { MvmChallengeMission } from "./mvm-challenges";

const CLEAN_SWEEP = {
	desc: "Finish the map without losing a wave.",
	name: "Clean Sweep",
} as const;
const UNTOUCHABLE = {
	desc: "Finish the map with no RED deaths.",
	name: "Untouchable",
} as const;

const ma = (
	ep: string,
	name: string,
	challenges: MvmChallengeMission["challenges"]
): MvmChallengeMission => ({ challenges, maps: [`mvm_ma_${ep}_`], name });

export const MA_MISSIONS = {
	ep1: ma("ep1", "Machine Attacks", {
		bare_knuckle_boss: {
			desc: "Land the final blow on the Giant Soldier Boss with a melee weapon.",
			name: "Bare-knuckle Boss",
		},
		blade_bearers: {
			desc: "Every RED player picks up the sword on Spy's secret route before the boss falls.",
			name: "Blade Bearers",
			win: true,
		},
		disarm_the_demoknights: {
			desc: "Get 10 melee kills on Demoknights.",
			name: "Disarm the Demoknights",
		},
		spys_secret_way: {
			desc: "Open Spy's secret button, then win without killing the boss.",
			name: "Spy's Secret Way",
		},
	}),
	ep2: ma("ep2", "Escape", {
		outrun_the_tank: {
			desc: "Break the stone wall with nobody crushed by the tank.",
			name: "Outrun the Tank",
		},
		perfect_laser_code: {
			desc: "Open the laser gate without touching a wrong control.",
			name: "Perfect Laser Code",
		},
		sap_dont_sneak: {
			desc: "Destroy all 5 sentries before reaching the sentry room.",
			name: "Sap, Don't Sneak",
		},
		untouched_generator: {
			desc: "Charge the generator without the robots ever starting a capture.",
			name: "Untouched Generator",
			win: true,
		},
	}),
	ep3: ma("ep3", "To a New Place", {
		car_crusher: {
			desc: "Break all 3 cars before the missile.",
			name: "Car Crusher",
		},
		giant_slayers: { desc: "Kill 4 giants.", name: "Giant Slayers" },
		missile_sprint: {
			desc: "Shoot down the missile before any giant spawns.",
			name: "Missile Sprint",
			win: true,
		},
	}),
	ep4: ma("ep4", "Reaper", {
		code_breaker: {
			desc: "Crack the third control code with no wrong answer.",
			name: "Code Breaker",
			win: true,
		},
		power_trio: {
			desc: "Take all 3 controls within 90 seconds of mission 3 starting.",
			name: "Power Trio",
		},
		reap_the_reaper: {
			desc: "Finish mission 2's Reaper with no RED deaths.",
			name: "Reap the Reaper",
		},
		strike_out_jakete: {
			desc: "Beat Jakete within 4 minutes of mission 4 starting.",
			name: "Strike out Jakete",
		},
	}),
	ep5: ma("ep5", "Into the Deep", {
		lights_out: {
			desc: "Break the light with nobody killed by the sparks.",
			name: "Lights Out",
		},
		pyro_twins: {
			desc: "Kill both Pyro bosses within 30 seconds of stopping the drill.",
			name: "Pyro Twins",
		},
		safe_descent: {
			desc: "No RED deaths from the descent's start to the crash.",
			name: "Safe Descent",
		},
		spelunker: {
			desc: "Find the hidden trigger, set off the hidden bomb and press the hidden button before the finish.",
			name: "Spelunker",
			win: true,
		},
	}),
	ep6: ma("ep6", "The Mastermind", {
		bomb_squad: {
			desc: "Break the bomb within 30 seconds of the last boss phase.",
			name: "Bomb Squad",
		},
		escape_artist: {
			desc: "Reach the escape platform before the countdown runs out.",
			name: "Escape Artist",
			win: true,
		},
		samurai_duel: {
			desc: "Kill Bannai with the Half-Zatoichi.",
			name: "Samurai Duel",
		},
		survive_the_finale: {
			desc: "No RED deaths between the third and fourth boss phases.",
			name: "Survive the Finale",
		},
	}),
	ep7: ma("ep7", "The Trial", {
		demolition_run: {
			desc: "Place all 3 dynamite within 60 seconds of finding them.",
			name: "Demolition Run",
		},
		giant_gauntlet: {
			desc: "Pass the final trial with at most 3 RED deaths.",
			name: "Giant Gauntlet",
			win: true,
		},
		out_snipe_duvada: {
			desc: "Finish Duvada with a headshot.",
			name: "Out-snipe Duvada",
		},
	}),
	ep8: ma("ep8", "The Waves", {
		iron_gate: {
			desc: "Reach the finale without the tank relay ever firing.",
			name: "Iron Gate",
			win: true,
		},
		reapers_gauntlet: {
			desc: "Beat all 4 Spencer phases with no RED deaths.",
			name: "Reaper's Gauntlet",
		},
		upgrade_recall: {
			desc: "Kill 8 Upgraded robots.",
			name: "Upgrade Recall",
		},
	}),
	ep9: ma("ep9", "The Battle Ships", {
		everyone_lands: {
			desc: "Every living RED player reaches the final area.",
			name: "Everyone Lands",
			win: true,
		},
		never_wiped: {
			desc: "Reach the final area without the robots ever winning.",
			name: "Never Wiped",
		},
	}),
	ep10: ma("ep10", "Death Ahead", {
		clean_sweep: CLEAN_SWEEP,
		mind_the_fan: {
			desc: "Finish the map with nobody killed by the fan.",
			name: "Mind the Fan",
			win: true,
		},
	}),
	ep10b: ma("ep10b", "Hell", {
		back_door: { desc: "Find the secret back door.", name: "Back Door" },
		hex_the_keeper: {
			desc: "Kill the Keeper with a spell.",
			name: "Hex the Keeper",
		},
		seven_channels: {
			desc: "Clear all seven levels without using the secret.",
			name: "Seven Channels",
			win: true,
		},
	}),
	ep11: ma("ep11", "We Are Back", {
		garbage_day: {
			desc: "Finish the map without the lost relay ever firing.",
			name: "Garbage Day",
			win: true,
		},
		no_port_hopping: {
			desc: "Beat Tinke Soldier within 60 seconds of it spawning.",
			name: "No Port Hopping",
		},
		titan_slayer: { desc: "Kill 3 Titans.", name: "Titan Slayer" },
	}),
	ep12: ma("ep12", "The Rebel Robot", {
		clean_sweep: CLEAN_SWEEP,
		repo_man: {
			desc: "Fill the final counter within 10 minutes of the wave starting.",
			name: "Repo Man",
			win: true,
		},
	}),
	ep12b1: ma("ep12b1", "Bumper Cars 1", {
		convoy: {
			desc: "4 or more RED players reach the finish together.",
			name: "Convoy",
			win: true,
		},
		party_of_six: {
			desc: "Fill the April Fools counter.",
			name: "Party of Six",
		},
	}),
	ep12b2: ma("ep12b2", "Bumper Cars 2", {
		beat_the_clock: {
			desc: "Finish within 3 minutes of the start.",
			name: "Beat the Clock",
			win: true,
		},
		clean_sweep: CLEAN_SWEEP,
	}),
	ep12b3: ma("ep12b3", "Bumper Cars 3", {
		everyone_is_here: {
			desc: "Every RED player touches the finish.",
			name: "Everyone Is Here",
			win: true,
		},
		lumberjack_proof: {
			desc: "Finish the map with nobody killed by a tree.",
			name: "Lumberjack-Proof",
		},
	}),
	ep13: ma("ep13", "Dust", {
		bridge_burner: {
			desc: "Beat all 4 Maha forms within 8 minutes of the boss fight starting.",
			name: "Bridge Burner",
			win: true,
		},
		fight_fire_with_fire: {
			desc: "Finish Maha's last form with the Phlogistinator or the Manmelter.",
			name: "Fight Fire with Fire",
		},
		stay_grounded: {
			desc: "No RED deaths from Maha's second death to the third.",
			name: "Stay Grounded",
		},
	}),
	ep14: ma("ep14", "Welcome to Mann City", {
		bad_luck: { desc: "Kill 10 Luck or Bad robots.", name: "Bad Luck" },
		clean_sweep: { ...CLEAN_SWEEP, win: true },
		untouchable: UNTOUCHABLE,
	}),
	ep15: ma("ep15", "The Way to the Main Base", {
		champions_rules: {
			desc: "Finish Champion(Reaper) with a melee weapon.",
			name: "Champion's Rules",
		},
		convoy_breaker: {
			desc: "Destroy the last convoy tank before any tank drops its bomb.",
			name: "Convoy Breaker",
			win: true,
		},
		reaper_hunt: {
			desc: "Kill 4 different Reapers.",
			name: "Reaper Hunt",
		},
	}),
	ep16: ma("ep16", "Final Fight!", {
		clean_sweep: { ...CLEAN_SWEEP, win: true },
		untouchable: UNTOUCHABLE,
	}),
	ep16b: ma("ep16b", "The Gray Arena", {
		clean_sweep: { ...CLEAN_SWEEP, win: true },
		reaper_reunion: {
			desc: "Kill one of each Reaper clone.",
			name: "Reaper Reunion",
		},
		untouchable: UNTOUCHABLE,
	}),
} satisfies Record<string, MvmChallengeMission>;
