// titan-seasonal: the all-crits event (#391), on Orange maps while an
// `allCrits` entry of effects.sp runs. No condition, attribute or cvar is
// changed, so nothing can be left behind: a shot is told to be a crit before it
// is fired (glow and sound), and a hit of a player that is not one yet (a
// sentry gun, a sniper rifle) is made one when it lands. The game multiplies
// the damage itself. Off again at the event's end, at the map's end and when
// the plugin unloads. Afterburn, bleeding and self damage stay as they are.

static bool s_bAllCrits;

bool AllCrits_On()
{
	return s_bAllCrits;
}

/** Every second from effects.sp, and false at the map's end and the plugin's. */
void AllCrits_Set(bool on)
{
	if (on == s_bAllCrits)
	{
		return;
	}
	s_bAllCrits = on;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client))
		{
			continue;
		}
		if (on)
		{
			AllCrits_OnClientPutInServer(client);
		}
		else
		{
			SDKUnhook(client, SDKHook_OnTakeDamage, AllCrits_OnTakeDamage);
		}
	}
	LogMessage("all crits %s", on ? "on" : "off");
}

void AllCrits_OnClientPutInServer(int client)
{
	if (s_bAllCrits)
	{
		SDKUnhook(client, SDKHook_OnTakeDamage, AllCrits_OnTakeDamage);
		SDKHook(client, SDKHook_OnTakeDamage, AllCrits_OnTakeDamage);
	}
}

public Action AllCrits_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	if (attacker <= 0 || attacker > MaxClients || attacker == victim || damage <= 0.0 || (damagetype & DMG_CRIT) != 0
		|| damagecustom == TF_CUSTOM_BURNING || damagecustom == TF_CUSTOM_BLEEDING)
	{
		return Plugin_Continue;
	}
	damagetype |= DMG_CRIT;
	return Plugin_Changed;
}
