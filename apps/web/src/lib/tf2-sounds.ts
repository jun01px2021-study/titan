// The Team Fortress 2 sounds the site plays in its own games: Fort Fortune, the
// jackpot draw, Farm defence and Hold the Beat. They are Valve's files, so they are not in the repository.
// FastDL keeps an .mp3 copy of each, and the site's /tf2-sounds route
// (app/tf2-sounds) passes on these names and no others.
import { FASTDL_BASE } from "./item-sounds";

/**
 * Every sound by name, with how loud it plays: the game's own files differ a
 * lot, and this evens them out. The comment is the file inside the game.
 */
export const TF2_SOUND_VOLUMES = {
	/** mvm/mvm_tank_smash.wav */
	"barn-hit": 0.8,
	/** mvm/mvm_bomb_warning.wav */
	"barn-warning": 0.5,
	/** ui/itemcrate_smash_ultrarare_short.wav */
	"big-win": 0.75,
	/** ui/credits_updated.wav */
	"bonus-spins": 1.6,
	/** weapons/wrench_hit_build_success1.wav */
	build: 0.9,
	/** mvm/mvm_money_pickup.wav */
	coins: 0.9,
	/** ui/itemcrate_smash_common.wav */
	"crate-open": 0.6,
	/** ui/itemcrate_shuffle.wav */
	"crate-shuffle": 1,
	/** mvm/melee_impacts/metal_gloves_hit_robo01.wav */
	"crop-hit": 0.35,
	/** passtime/crowd_cheer.wav */
	"crowd-cheer": 0.8,
	/** weapons/explode1.wav */
	explosion: 0.7,
	/** weapons/flame_thrower_loop.wav */
	"flame-shot": 0.2,
	/** mvm/giant_common/giant_common_explodes_01.wav */
	"giant-break": 0.7,
	/** mvm/giant_heavy/giant_heavy_entrance.wav */
	"giant-enter": 0.7,
	/** weapons/grenade_launcher_shoot.wav */
	"grenade-shot": 0.5,
	/** weapons/jar_explode.wav */
	"jar-splash": 0.6,
	/** weapons/jar_single.wav */
	"jar-throw": 2,
	/** misc/your_team_won.mp3 */
	"map-finished": 0.75,
	/** weapons/minigun_shoot.wav */
	"minigun-shot": 0.22,
	/** player/spy_uncloak.wav */
	raid: 1.4,
	/** ui/trade_up_apply_stamp.wav */
	"reel-stop": 1.5,
	/** weapons/wrench_hit_build_success2.wav */
	repair: 0.9,
	/** mvm/physics/robo_impact_hard_01.wav */
	"robot-break-1": 0.7,
	/** mvm/physics/robo_impact_hard_04.wav */
	"robot-break-2": 0.7,
	/** weapons/rocket_shoot.wav */
	"rocket-shot": 0.7,
	/** weapons/sapper_timer.wav */
	"sapper-noise": 0.35,
	/** weapons/scatter_gun_shoot.wav */
	"scatter-shot": 0.35,
	/** weapons/sentry_rocket.wav */
	"sentry-rocket": 0.5,
	/** weapons/sentry_shoot.wav */
	"sentry-shot": 0.4,
	/** weapons/sentry_shoot2.wav */
	"sentry-shot-2": 0.4,
	/** weapons/sentry_shoot3.wav */
	"sentry-shot-3": 0.4,
	/** weapons/medi_shield_deploy.wav */
	shield: 0.6,
	/** player/spy_shield_break.wav */
	"shield-break": 0.7,
	/** weapons/sniper_shoot.wav */
	"sniper-shot": 0.5,
	/** weapons/syringegun_shoot.wav */
	"syringe-shot": 0.5,
	/** mvm/mvm_bought_upgrade.wav */
	upgrade: 1.1,
	/** music/mvm_end_wave.wav */
	"wave-held": 0.5,
	/** music/mvm_lost_wave.wav */
	"wave-lost": 0.6,
	/** music/mvm_start_wave.wav */
	"wave-start": 0.5,
} as const;

export type Tf2Sound = keyof typeof TF2_SOUND_VOLUMES;

export const TF2_SOUNDS = Object.keys(TF2_SOUND_VOLUMES) as Tf2Sound[];

/** Same-origin URL of a sound. */
export const tf2SoundUrl = (name: Tf2Sound): string =>
	`/tf2-sounds/${name}.mp3`;

/** The FastDL file behind "<name>.mp3", or null when it is not one of ours. */
export function tf2SoundSource(file: string): string | null {
	const name = TF2_SOUNDS.find((sound) => file === `${sound}.mp3`);
	return name ? `${FASTDL_BASE}/resource/hype-web/sounds/${name}.mp3` : null;
}
