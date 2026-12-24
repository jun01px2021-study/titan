// Which animation each of TF2's taunt items plays, by definition index: the
// clip names of tools/tf-assets/lists/anims.txt. TF2's files name many of
// them after the workshop entry and not the item (The Carlton is
// "fresh_beats", Bad Pipes "true_scotsmans_call"), so titles don't match. The
// scene (.vcd) the item names in items_game.txt says which one it is.
// A partner taunt plays the wait for a partner: he is alone here. A taunt
// that is not in the table (the newest ones) has no animation extracted yet.
// A ride plays the rider's own move: the site has no vehicle models. The
// Victory Lap's clip is not made: all he does is sit in a car that isn't there.

import type { TfClass } from "./positions";

/** The clips of each taunt item, best first. */
export const TAUNT_CLIPS: Readonly<Record<number, readonly string[]>> = {
	167: ["high_five_wait", "high_five"], // The High Five!
	438: ["replay"], // The Director's Vision
	463: ["schadenfreude"], // The Schadenfreude
	477: ["meet_the_medic"], // Meet the Medic
	1015: ["brutal_legend"], // The Shred Alert
	1106: ["square_dance", "square_dance_intro"], // Square Dance
	1107: ["flippin_wait", "flippin_flip"], // Flippin' Awesome
	1108: ["buy_a_life"], // Buy a Life
	1109: ["xray"], // Results Are In
	1110: ["rps_start"], // Rock, Paper, Scissors
	1111: ["skullcracker_wait", "skullcracker"], // Skullcracker
	1112: ["party_trick"], // Party Trick
	1113: ["coffee"], // Fresh Brewed Victory
	1114: ["nuke"], // Spent Well Spirits
	1115: ["killer_time"], // Rancho Relaxo
	1116: ["i_see_you"], // I See You
	1117: ["bat_man"], // Battin' a Thousand
	1118: ["conga"], // Conga
	1119: ["chicken"], // Deep Fried Desire
	1120: ["woohoo"], // Oblooterated
	1157: ["kazotsky_kick"], // Kazotsky Kick
	1162: ["mannrobics"], // Mannrobics
	1168: ["fresh_beats"], // The Carlton
	1172: ["victory_lap"], // The Victory Lap
	1174: ["table_flip"], // The Table Tantrum
	1175: ["table_flip"], // The Boiling Point: the same scenes with another table
	1182: ["yeti_punch"], // Yeti Punch
	1183: ["yeti_smash"], // Yeti Smash
	1196: ["panzer_pants"], // Panzer Pants
	1197: ["scooty_scoot"], // The Scooty Scoot
	30570: ["pool_party"], // Pool Party
	30572: ["boston_breakdance"], // The Boston Breakdance
	30609: ["killer_solo"], // The Killer Solo
	30614: ["most_wanted"], // Most Wanted
	30615: ["box_trot"], // The Box Trot
	30616: ["soviet_showoff"], // The Proletariat Posedown
	30618: ["bucking_bronco"], // Bucking Bronco
	30621: ["burstchester"], // Burstchester
	30671: ["true_scotsmans_call"], // Bad Pipes
	30672: ["zoomin_broom"], // Zoomin' Broom
	30673: ["maggots_condolence"], // Soldier's Requiem
	30761: ["fumblers_fanfare"], // The Fubar Fanfare
	30762: ["disco_fever"], // Disco Fever
	30763: ["spring_rider"], // The Balloonibouncer
	30816: ["second_rate_sorcery"], // Second Rate Sorcery
	30839: ["didgeridrongo"], // Didgeridrongo
	30840: ["scotsmans_stagger"], // Scotsmann's Stagger
	30842: ["bumpkins_banjo"], // The Dueling Banjo
	30843: ["workout"], // The Russian Arms Race
	30844: ["soviet_strongarm"], // The Soviet Strongarm
	30845: ["jackhammer_rodeo"], // The Jumping Jack
	30876: ["grilled_gunman"], // The Headcase
	30917: ["trackmans_touchdown"], // The Trackman's Touchdown
	30918: ["surgeons_squeezebox"], // Surgeon's Squeezebox
	30919: ["skating_scorcher"], // The Skating Scorcher
	30920: ["bunnyhopper"], // The Bunnyhopper
	30921: ["runners_rhythm"], // Runner's Rhythm
	30922: ["luxury_lounge"], // Luxury Lounge
	31153: ["pooped_deck"], // The Pooped Deck
	31154: ["time_out_therapy"], // Time Out Therapy
	31155: ["rocket_jockey"], // Rocket Jockey
	31156: ["boston_boarder"], // The Boston Boarder
	31157: ["scorchers_solo"], // Scorcher's Solo
	31160: ["texas_truckin"], // Texas Truckin'
	31161: ["spin_to_win"], // Spin-to-Win
	31162: ["fist_bump_wait", "fist_bump"], // The Fist Bump
	31201: ["ship_wheel"], // The Drunken Sailor
	31202: ["profane_puppeteer"], // The Profane Puppeteer
	31203: ["mannbulance"], // The Mannbulance!
	31207: ["bare_knuckle_beatdown"], // Bare Knuckle Beatdown
	31233: ["homerunners_hobby"], // The Homerunner's Hobby
	31236: ["doctors_defibrillators"], // Doctor's Defibrillators
	31237: ["shooters_stakeout"], // Shooter's Stakeout
	31239: ["hot_wheeler"], // The Hot Wheeler
	31286: ["texas_twirl_em"], // Texas Twirl 'Em
	31288: ["scaredy_cat"], // The Scaredy-Cat!
	31289: ["crypt_creeper"], // The Crypt Creeper
	31290: ["travel_agent"], // The Travel Agent
	31291: ["drunk_manns_cannon"], // Drunk Mann's Cannon
	31292: ["shanty_shipmate"], // Shanty Shipmate
	31320: ["russian_rubdown"], // Russian Rubdown
	31321: ["tailored_terminal"], // Tailored Terminal
	31322: ["roasty_toasty"], // Roasty Toasty
	31347: ["star_spangled_strategy"], // Star-Spangled Strategy
	31348: ["killer_joke"], // Killer Joke
	31349: ["head_doctor"], // The Head Doctor
	31351: ["tuefort_tango"], // Teufort Tango
	31352: ["road_rager"], // The Road Rager
	31354: ["killer_signature"], // The Killer Signature
	31380: ["roar_owar"], // Roar O'War
	31381: ["neck_snap"], // Neck Snap
	31382: ["borrowed_bones"], // Borrowed Bones
	31412: ["cheers"], // Cheers!
	31413: ["mourning_mercs"], // Mourning Mercs
	31414: ["foul_play"], // Foul Play
	31438: ["can_it"], // Can It!
	31439: ["cremators_condolences"], // Cremators Condolences
	31440: ["straight_shooter_tutor"], // Straight Shooter Tutor
	31441: ["unleashed_rage"], // Unleashed Rage
	31465: ["crushing_headache"], // Crushing Defeat
	31466: ["peace_out"], // Peace Out
	31467: ["commending_clap"], // Commending Clap
	31468: ["punchline"], // The Punchline
	31491: ["curtain_call"], // Curtain Call
	31492: ["peace"], // Peace!
	31493: ["forehead_slice"], // Fore-Head Slice
	31518: ["final_score"], // The Final Score
	31519: ["bear_hug_wait", "bear_hug"], // Bear Hug
	31520: ["texan_trickshot"], // Texan Trickshot
	31521: ["flag"], // Flying Colors
	31545: ["heartbreaker"], // Heartbreaker
	31546: ["healthcare_hog"], // Healthcare Hog
	31547: ["ring_king"], // Ring King
	31576: ["dead_manns_drink"], // Dead Mann's Drink
	31577: ["critical_fail"], // The Critical Fail
	31578: ["chair_holder"], // Chairholder
	31602: ["circuit_breaker"], // The Circuit Breaker
	31603: ["buffoons_bivouac"], // Buffoon's Bivouac
	31604: ["fauxcalization"], // Faux-calization
	31605: ["friendly_fire"], // Friendly Fire
	31630: ["hippocratic_hypocrite"], // Hippocratic Hypocrite
	31631: ["one_eyed_punt"], // One-Eyed Punt!
	31632: ["showrunners_spirit"], // Showrunner's Spirit
	31633: ["barrel_roll"], // Barrel Roll
	31634: ["sear_you_later"], // Sear You Later
	31658: ["tex_support"], // Tex Support
	31659: ["get_well_soon"], // Get Well Soon
	31660: ["easy_breeze"], // No Sweat!
};

/** The clip a taunt item plays, of the `has` a class has; undefined when it
 * has none of them. */
export function tauntClip(
	defindex: number,
	has: readonly { name: string }[]
): string | undefined {
	return TAUNT_CLIPS[defindex]?.find((clip) =>
		has.some(({ name }) => name === clip)
	);
}

/** Taunts whose clip more classes have than can start it: the others only
 * play the partner's side of it. */
const STARTED_BY: ReadonlyMap<number, TfClass> = new Map([
	[31_381, "soldier"], // Neck Snap
	[31_519, "heavy"], // Bear Hug
]);

/** The clips of a taunt item for one class, best first; none when the class
 * can't do it. That the class has one of them is not said here. */
export function tauntClipsFor(
	defindex: number,
	cls: string
): readonly string[] {
	const only = STARTED_BY.get(defindex);
	return only && only !== cls ? [] : (TAUNT_CLIPS[defindex] ?? []);
}
