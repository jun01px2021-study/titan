// titan-effects: the sounds of Entrance Theme (entrance.sp) and Spray Sound
// (spraysound.sp) items. Every file is one of TF2's own, so nobody downloads
// anything; an item whose function is not listed plays nothing.
//
// The shop's copy of these rows is packages/contracts/src/entrance-spray-sounds.ts;
// the test scripts/game/entrance-spray-sounds.test.ts keeps the two the same.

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
	"spraysound|cash_in|ui/credits_updated.wav|0.7"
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
