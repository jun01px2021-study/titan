// titan-effects: the sounds of Entrance Theme (entrance.sp) and Spray Sound
// (spraysound.sp) items, of Round Start Music (roundstart.sp) and Round Music
// (roundmusic.sp). Every file is one of TF2's own, so nobody downloads
// anything; an item whose function is not listed plays nothing.
//
// The shop's copy of these rows is entrance-spray-sounds.ts and round-music.ts
// in packages/contracts/src; the test scripts/game/entrance-spray-sounds.test.ts keeps the two the same.

/** `loadout slot|item function|file under sound/|seconds`. */
static const char s_sStockSounds[][] =
{
	"entrancetheme|crowd_cheer|passtime/crowd_cheer.wav|4.7",
	"entrancetheme|crowd_boo|passtime/crowd_boo.wav|7.1",
	"entrancetheme|whistle|passtime/whistle.wav|2.6",
	"entrancetheme|ship_horn|ambient_mp3/mvm_warehouse/ship_horn_01.mp3|6.2",
	"entrancetheme|stadium_horn|passtime/horn_big.wav|5.1",
	"entrancetheme|strongman_bell|misc/halloween/strongman_bell_01.wav|3.0",
	"entrancetheme|war_conch|items/samurai/tf_conch.wav|3.6",
	"entrancetheme|zen_bell|items/japan_fundraiser/tf_zen_bell_01.wav|8.0",
	"entrancetheme|rank_up|ui/mm_rank_up.wav|2.9",
	"entrancetheme|trombone|music/trombonetauntv2.mp3|3.5",
	"entrancetheme|happy_birthday|misc/happy_birthday.wav|7.6",
	"entrancetheme|champion|ui/mm_rank_four_achieved.wav|7.9",
	"spraysound|banana_slip|misc/banana_slip.wav|0.5",
	"spraysound|ball_smack|passtime/ball_smack.wav|1.6",
	"spraysound|jar_smash|weapons/jar_explode.wav|1.4",
	"spraysound|flame_out|player/flame_out.wav|2.0",
	"spraysound|flame_burst|misc/flame_engulf.wav|2.5",
	"spraysound|bumper_car|player/taunt_bumper_car_horn.wav|0.4",
	"spraysound|bell|player/taunt_sfx_bell_single.wav|1.4",
	"spraysound|jingle_bells|misc/jingle_bells/jingle_bells_nm_01.wav|1.6",
	"spraysound|paint_can|ui/item_paint_can_pickup.wav|1.1",
	"spraysound|cash_in|ui/credits_updated.wav|0.7",
	"roundstartmusic|fortress_reel|music/fortress_reel.wav|9.2",
	"roundstartmusic|tank_wave|music/mvm_start_tank_wave.wav|17.2",
	"roundstartmusic|first_wave|music/mvm_start_wave.wav|26.2",
	"roundstartmusic|last_wave|music/mvm_start_last_wave.wav|29.7",
	"roundstartmusic|conga|music/conga_sketch_167bpm_01-04.wav|23.0",
	"roundstartmusic|bonus_round|music/bonus_round_30.wav|30.5",
	"roundstartmusic|kazotsky_kick|music/cossack_sandvich.wav|33.0",
	"roundmusic|drunken_pipe_bomb|ui/cyoa_musicdrunkenpipebomb.mp3|53.951",
	"roundmusic|intruder_alert|ui/cyoa_musicintruderalert.mp3|111.629",
	"roundmusic|right_behind_you|ui/cyoa_musicrightbehindyou.mp3|95.486",
	"roundmusic|faster_than_a_speeding_bullet|ui/cyoa_musicfasterthanaspeedingbullet.mp3|83.260",
	"roundmusic|more_gun|ui/cyoa_musicmoregun.mp3|127.982",
	"roundmusic|playing_with_danger|ui/cyoa_musicplayingwithdanger.mp3|241.327",
	"roundmusic|medic|ui/cyoa_musicmedic.mp3|165.520",
	"roundmusic|carousel_of_curses|music/carousel_of_curses.wav|43.733",
	"roundmusic|team_fortress_2|ui/cyoa_musicteamfortress2.mp3|67.143"
};

/** Fills `file` and `seconds` for an item function; "" when it is not listed. */
bool StockSound_Find(const char[] slot, const char[] itemFunction, char[] file, int maxlen, float &seconds)
{
	char parts[4][96];
	for (int i = 0; i < sizeof(s_sStockSounds); i++)
	{
		ExplodeString(s_sStockSounds[i], "|", parts, sizeof(parts), sizeof(parts[]));
		if (StrEqual(parts[0], slot) && StrEqual(parts[1], itemFunction))
		{
			strcopy(file, maxlen, parts[2]);
			seconds = StringToFloat(parts[3]);
			return true;
		}
	}
	file[0] = '\0';
	seconds = 0.0;
	return false;
}
