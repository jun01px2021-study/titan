// Machine Attacks challenges (#934), ep1 to ep16b. Detection lives in
// game/custom/mvm/challenges/<map>.cfg; names here must match the configs.
// Each episode has its ordinary steps first (`normal`: the missions, bosses
// and the finish, done by playing it through) and then its hard ones (#1482).
// ep10 on is in ./mvm-challenges-ma-late.ts.
import type { MvmChallengeMission } from "./mvm-challenges";
import { MA_LATE_MISSIONS } from "./mvm-challenges-ma-late";
import { ma } from "./mvm-challenges-ma-mission";

export const MA_MISSIONS = {
	ep1: ma(
		"ep1",
		"Machine Attacks",
		{
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			giant_boss: {
				desc: "Defeat the Giant Soldier Boss.",
				name: "Boss Down",
			},
			sewer_route: {
				desc: "Fight your way through the sewer.",
				name: "Sewer Route",
			},
		},
		{
			bare_knuckle_boss: {
				desc: "Find the Giant Soldier Boss in the briefcase room of the BLU base. Land the last hit on it with a melee weapon.",
				name: "Bare-knuckle Boss",
			},
			blade_bearers: {
				desc: "Go down to the money room under the RED spawn. Every RED player takes the glowing sword at its far wall before the boss dies.",
				name: "Blade Bearers",
				win: true,
			},
			disarm_the_demoknights: {
				desc: "Kill 10 Demoknights with melee weapons. The whole team counts together.",
				name: "Disarm the Demoknights",
			},
			spys_secret_way: {
				desc: "In the money room under the RED spawn, shoot the small button on the far wall. Then stand in the corner where you came in. The boss must stay alive.",
				name: "Spy's Secret Way",
			},
		}
	),
	ep2: ma(
		"ep2",
		"Escape",
		{
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			generator: {
				desc: "Charge the generator.",
				name: "Full Power",
			},
			laser_gate: {
				desc: "Open the laser gate.",
				name: "Lasers Off",
			},
			stone_wall: {
				desc: "Break through the stone wall.",
				name: "Wall Breaker",
			},
		},
		{
			outrun_the_tank: {
				desc: "Shoot the big rock at the end of the tunnel until it breaks. The tank behind you may not crush anyone.",
				name: "Outrun the Tank",
			},
			perfect_laser_code: {
				desc: "At the laser gate, walk into the four marked controls in the right order. Nobody may touch a wrong control.",
				name: "Perfect Laser Code",
			},
			sap_dont_sneak: {
				desc: "Destroy all 5 sentry guns after the laser room. Do it before anyone walks up to the control desk that switches them off.",
				name: "Sap, Don't Sneak",
			},
			untouched_generator: {
				desc: "When the generator charges, always keep a living RED player on its control point. The robots may not even start to capture it.",
				name: "Untouched Generator",
				win: true,
			},
		}
	),
	ep3: ma(
		"ep3",
		"To a New Place",
		{
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			missile: {
				desc: "Destroy the missile.",
				name: "Missile Down",
			},
		},
		{
			car_crusher: {
				desc: "Shoot the 3 robot cars until all of them break. Do it before the missile is destroyed.",
				name: "Car Crusher",
			},
			giant_slayers: {
				desc: "Kill 4 giant robots. They come one at a time, so leave the missile alone until then.",
				name: "Giant Slayers",
			},
			missile_sprint: {
				desc: "Destroy the missile before a third giant robot comes. A new giant only comes after the last one dies, so leave one alive.",
				name: "Missile Sprint",
				win: true,
			},
		}
	),
	ep4: ma(
		"ep4",
		"Reaper",
		{
			controls: {
				desc: "Take all 3 controls in mission 3.",
				name: "In Control",
			},
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			jakete: {
				desc: "Defeat Jakete.",
				name: "Jakete Down",
			},
			mission_2_boss: {
				desc: "Defeat mission 2's boss.",
				name: "Cymanic Down",
			},
		},
		{
			code_breaker: {
				desc: "In mission 3, step on the three code spots by the locked door in this order: BAC BCA CAB. One wrong spot fails it.",
				name: "Code Breaker",
				win: true,
			},
			power_trio: {
				desc: "Turn on all 3 controllers of the elevator within 90 seconds after mission 3 starts. Split up, one group for each.",
				name: "Power Trio",
			},
			reap_the_reaper: {
				desc: "Beat Cymanic, the boss of mission 2. No RED player may die from the start of mission 2 until he stays down.",
				name: "Reap the Reaper",
			},
			strike_out_jakete: {
				desc: "Beat Jakete, the boss at the elevator, within 4 minutes after mission 4 starts.",
				name: "Strike out Jakete",
			},
		}
	),
	ep5: ma(
		"ep5",
		"Into the Deep",
		{
			elevator: {
				desc: "Survive the elevator crash.",
				name: "Going Down",
			},
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			twins: {
				desc: "Defeat both Pyro bosses.",
				name: "Twins Down",
			},
		},
		{
			lights_out: {
				desc: "After the crash, break the lamp in the wrecked elevator. The sparks may not kill anyone.",
				name: "Lights Out",
			},
			pyro_twins: {
				desc: "Two giant Pyros stop the elevator, one on each side. Kill both within 30 seconds after the drill stops.",
				name: "Pyro Twins",
			},
			safe_descent: {
				desc: "No RED player may die from the moment the elevator starts down until it crashes.",
				name: "Safe Descent",
			},
			spelunker: {
				desc: "In the caves after the crash: push the loose box into its place with melee, shoot the barrel, hit the button with melee. Then finish the map.",
				name: "Spelunker",
				win: true,
			},
		}
	),
	ep6: ma(
		"ep6",
		"The Mastermind",
		{
			bannai: {
				desc: "Defeat Bannai.",
				name: "Bannai Down",
			},
			boss_door: {
				desc: "Reach the boss door together.",
				name: "Knock Knock",
			},
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			gate_button: {
				desc: "Unlock the gate button.",
				name: "Gate Crasher",
			},
		},
		{
			bomb_squad: {
				desc: "After Bannai's last phase, shoot the closed door together. Break it within 60 seconds.",
				name: "Bomb Squad",
			},
			escape_artist: {
				desc: "After Bannai you have 5 minutes to escape. Reach the platform behind the last doors of the corridor before the time runs out.",
				name: "Escape Artist",
				win: true,
			},
			samurai_duel: {
				desc: "Land the killing hit on Bannai, the boss, with the Half-Zatoichi (the katana of Soldier and Demoman). Any of his phases counts.",
				name: "Samurai Duel",
			},
			survive_the_finale: {
				desc: "Bannai comes back again and again. In his fourth and last phase, beat him without any RED player dying.",
				name: "Survive the Finale",
			},
		}
	),
	ep7: ma(
		"ep7",
		"The Trial",
		{
			dynamite: {
				desc: "Place all 3 dynamite.",
				name: "Short Fuse",
			},
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			trial: {
				desc: "Pass the trial.",
				name: "Trial Passed",
			},
		},
		{
			demolition_run: {
				desc: "Find the dynamite. Then place all 3 pieces within 60 seconds.",
				name: "Demolition Run",
			},
			giant_gauntlet: {
				desc: "Pass the last trial. At most 3 RED players may die from its start to its end.",
				name: "Giant Gauntlet",
				win: true,
			},
			out_snipe_duvada: {
				desc: "Land the killing hit on Duvada, the boss, with a headshot.",
				name: "Out-snipe Duvada",
			},
		}
	),
	ep8: ma(
		"ep8",
		"The Waves",
		{
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			hack_46: {
				desc: "Hold out until the hack reaches 46%.",
				name: "Halfway In",
			},
			hack_90: {
				desc: "Hold out until the hack reaches 90%.",
				name: "Almost There",
			},
			spencer: {
				desc: "Defeat Spencer.",
				name: "Spencer Down",
			},
		},
		{
			iron_gate: {
				desc: "Get to the open ship at the end. No tank may drop its bomb in the whole map: one bomb fails this until the map starts again.",
				name: "Iron Gate",
				win: true,
			},
			reapers_gauntlet: {
				desc: "Beat Spencer, the last boss, all 4 times. No RED player may die from the moment he first appears.",
				name: "Reaper's Gauntlet",
			},
			upgrade_recall: {
				desc: "Kill 8 of the Upgraded robots near the end of the map. The whole team counts together.",
				name: "Upgrade Recall",
			},
		}
	),
	ep9: ma(
		"ep9",
		"The Battle Ships",
		{
			finish: {
				desc: "Finish the episode.",
				name: "Mission Complete",
			},
			three_ships: {
				desc: "Outlast the three battle ships.",
				name: "Ship Shape",
			},
		},
		{
			everyone_lands: {
				desc: "Jump when you hear JUMP NOW and steer your parachute to the giant ship. Every RED player must stand at the landing place before the map ends.",
				name: "Everyone Lands",
				win: true,
			},
			never_wiped: {
				desc: "Land on the giant ship without losing a wave first. Your whole team may never be dead at the same time.",
				name: "Never Wiped",
			},
		}
	),
	...MA_LATE_MISSIONS,
} satisfies Record<string, MvmChallengeMission>;
