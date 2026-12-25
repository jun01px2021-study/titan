// titan-consumables: the gate, apply and clean-up of the newer items of #935.
// They go through fieldgear.sp like the ones of conjure.sp and trick.sp: they wait
// for the site's answer and are given back when they cannot be delivered.
//
//   Duck Rain   ducks with XP all over the map (duckrain.sp)
//   Moon Boots  low gravity around the user (moonboots.sp)
//   Buddy Bond  more XP near one teammate, until the map ends (buddy.sp)
//   Fireworks Finale  fireworks over the user when the round ends (roundfire.sp)
//   Kill Feed Glow  an icon and words on the user's kills, until the map ends (killglow.sp)
//   Haunt Ticket  a ghost where the user died, until the map ends (haunt.sp)
//   Mini Monoculus  a small Monoculus follows the user, until the map ends (minieye.sp)
//
// Off in MvM, Attack on Teufort, Dodgeball and the special modes (Field_ModeAllows).

bool Extra_Is(const char[] fn)
{
	if (StrEqual(fn, KILLGLOW_FUNCTION) || StrEqual(fn, HAUNT_FUNCTION) || StrEqual(fn, MINIEYE_FUNCTION))
	{
		return true;
	}
	return StrEqual(fn, DUCKRAIN_FUNCTION) || StrEqual(fn, MOONBOOTS_FUNCTION)
		|| StrEqual(fn, BUDDY_FUNCTION) || StrEqual(fn, ROUNDFIRE_FUNCTION);
}

/** Plugin start, after the hooks of fieldgear.sp. */
void Extra_Init()
{
	RoundFire_Init();
	KillGlow_Init();
	Haunt_Init();
}

/** Needs entity room when it is used. The Fireworks Finale looks for room at the round end. */
bool Extra_Spawns(const char[] fn)
{
	return StrEqual(fn, DUCKRAIN_FUNCTION);
}

/** Every map start. */
void Extra_Precache()
{
	DuckRain_Precache();
	MoonBoots_Precache();
	RoundFire_Precache();
	Haunt_Precache();
}

/** Refusals before the consume: the item is not spent. The user is alive and on a team. */
bool Extra_CheckUsable(int client, const char[] fn)
{
	if (StrEqual(fn, DUCKRAIN_FUNCTION))
	{
		return DuckRain_CheckUsable(client);
	}
	if (StrEqual(fn, BUDDY_FUNCTION))
	{
		return Buddy_CheckUsable(client);
	}
	if (StrEqual(fn, ROUNDFIRE_FUNCTION))
	{
		return RoundFire_CheckUsable(client);
	}
	if (StrEqual(fn, KILLGLOW_FUNCTION))
	{
		return KillGlow_CheckUsable(client);
	}
	if (StrEqual(fn, HAUNT_FUNCTION))
	{
		return Haunt_CheckUsable(client);
	}
	if (StrEqual(fn, MINIEYE_FUNCTION))
	{
		return MiniEye_CheckUsable(client);
	}
	return MoonBoots_CheckUsable(client);
}

/** The site confirmed the consume. `choice` is the picked teammate's userid. False = refund. */
bool Extra_Apply(int client, const char[] fn, const char[] choice, const char[] eventId)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2)
	{
		return false;
	}
	if (StrEqual(fn, DUCKRAIN_FUNCTION))
	{
		return DuckRain_Apply(client);
	}
	if (StrEqual(fn, BUDDY_FUNCTION))
	{
		return Buddy_Apply(client, GetClientOfUserId(StringToInt(choice)), eventId);
	}
	if (StrEqual(fn, ROUNDFIRE_FUNCTION))
	{
		return RoundFire_Apply(client);
	}
	if (StrEqual(fn, KILLGLOW_FUNCTION))
	{
		return KillGlow_Apply(client, choice);
	}
	if (StrEqual(fn, HAUNT_FUNCTION))
	{
		return Haunt_Apply(client);
	}
	if (StrEqual(fn, MINIEYE_FUNCTION))
	{
		return MiniEye_Apply(client);
	}
	return MoonBoots_Apply(client);
}

/** Humans and bots, not for a Dead Ringer. */
void Extra_OnDeath(int client)
{
	MoonBoots_OnDeath(client);
	RoundFire_OnDeath(client);
}

/** Also a new class. */
void Extra_OnSpawn(int client)
{
	MoonBoots_OnSpawn(client);
	Haunt_OnSpawn(client);
	MiniEye_OnSpawn(client);
}

/** A round started or ended, or the plugin is unloaded. A Buddy Bond stays for the map. */
void Extra_RemoveAll()
{
	DuckRain_End("the round changed or the plugin was unloaded");
	MoonBoots_End("the round changed or the plugin was unloaded");
	Haunt_RemoveAll(); // the tickets stay on for the map
}

/** The player leaves. */
void Extra_ResetClient(int client)
{
	MoonBoots_ResetClient(client);
	Buddy_ResetClient(client);
	RoundFire_ResetClient(client);
	KillGlow_ResetClient(client);
	Haunt_ResetClient(client);
	MiniEye_ResetClient(client);
}

void Extra_OnMapEnd()
{
	DuckRain_OnMapEnd();
	MoonBoots_OnMapEnd();
	Buddy_OnMapEnd();
	RoundFire_OnMapEnd();
	KillGlow_OnMapEnd();
	Haunt_OnMapEnd();
	MiniEye_OnMapEnd();
}
