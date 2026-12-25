// titan-consumables: the gate, apply and clean-up of the newer items of #935.
// They go through fieldgear.sp like the ones of conjure.sp and trick.sp: they wait
// for the site's answer and are given back when they cannot be delivered.
//
//   Duck Rain   ducks with XP all over the map (duckrain.sp)
//   Moon Boots  low gravity around the user (moonboots.sp)
//
// Off in MvM, Attack on Teufort, Dodgeball and the special modes (Field_ModeAllows).

bool Extra_Is(const char[] fn)
{
	return StrEqual(fn, DUCKRAIN_FUNCTION) || StrEqual(fn, MOONBOOTS_FUNCTION);
}

/** Needs entity room when it is used. */
bool Extra_Spawns(const char[] fn)
{
	return StrEqual(fn, DUCKRAIN_FUNCTION);
}

/** Every map start. */
void Extra_Precache()
{
	DuckRain_Precache();
	MoonBoots_Precache();
}

/** Refusals before the consume: the item is not spent. The user is alive and on a team. */
bool Extra_CheckUsable(int client, const char[] fn)
{
	if (StrEqual(fn, DUCKRAIN_FUNCTION))
	{
		return DuckRain_CheckUsable(client);
	}
	return MoonBoots_CheckUsable(client);
}

/** The site confirmed the consume. False = refund. */
bool Extra_Apply(int client, const char[] fn)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2)
	{
		return false;
	}
	if (StrEqual(fn, DUCKRAIN_FUNCTION))
	{
		return DuckRain_Apply(client);
	}
	return MoonBoots_Apply(client);
}

/** Humans and bots, not for a Dead Ringer. */
void Extra_OnDeath(int client)
{
	MoonBoots_OnDeath(client);
}

/** Also a new class. */
void Extra_OnSpawn(int client)
{
	MoonBoots_OnSpawn(client);
}

/** A round started or ended, or the plugin is unloaded. */
void Extra_RemoveAll()
{
	DuckRain_End("the round changed or the plugin was unloaded");
	MoonBoots_End("the round changed or the plugin was unloaded");
}

/** The player leaves. */
void Extra_ResetClient(int client)
{
	MoonBoots_ResetClient(client);
}

void Extra_OnMapEnd()
{
	DuckRain_OnMapEnd();
	MoonBoots_OnMapEnd();
}
