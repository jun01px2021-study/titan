// Which perks of Roll the Dice (RTD 2.5.5) the Idle server has (titantf/titan#1816). Players stand there side by
// side, many of them AFK on the target spot, so a roll may only touch the player who rolled. Left out: every perk
// that hurts, moves, stuns or shakes someone else or puts something solid on the map, and every perk with more
// damage, god mode, speed or ammo, which `!farmshop` has. A perk that is not named here (a newer RTD) is off.
// titan-admin/rtdguard.sp turns the others off in RTD itself; titan-consumables asks for its RTD items.
#if defined _titan_rtd_idle_included
 #endinput
#endif
#define _titan_rtd_idle_included

/** Pure: may this perk (its token in configs/rtd2_perks.default.cfg) be rolled on the Idle server? */
stock bool TitanRtdIdle_Allowed(const char[] token)
{
	static const char allowed[][] =
	{
		"lowgravity", "invisibility", "infinitecloak", "snail", "ignition", "lowhealth", "drugged", "blind",
		"forcedtaunt", "monochromia", "earthquake", "funnyfeeling", "badsauce", "infinitejump", "bighead", "tinymann",
		"firework", "stronggravity", "eyeforaneye", "weakened", "extraammo", "suffocation", "outline", "vital",
		"nogravity", "strongrecoil", "cursed", "inclineproblem", "springshoes", "lag", "wastedroll", "mercsdietwice",
		"drunkwalk", "hellsreach", "vampire", "smite", "frog", "paranoia", "heavyrockets", "weaponmixup", "autoheal"
	};
	for (int i = 0; i < sizeof(allowed); i++)
	{
		if (StrEqual(token, allowed[i]))
		{
			return true;
		}
	}
	return false;
}

/** Is this the Idle server (titan-server's `titan_idle`)? */
stock bool TitanRtdIdle_Is()
{
	static ConVar idle;
	if (idle == null)
	{
		idle = FindConVar("titan_idle");
	}
	return idle != null && idle.BoolValue;
}
