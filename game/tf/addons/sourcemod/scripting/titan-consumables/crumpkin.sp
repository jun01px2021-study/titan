// titan-consumables: the Crumpkin Patch (titantf/titan#891). Three to five
// crumpkins, TF2's Halloween pumpkins, land around the user any time of year,
// through titan-supply's TitanSupply_SpawnCrumpkins (the pickups of
// sm_spawncrumpkins). Anyone can grab one, the enemy included: 3 seconds of
// crits each. They pay nothing, and lie there for 30 seconds.
// Refused (not spent) while dead, when titan-supply is not loaded, with too few
// players on the teams, after CRUMPKIN_PER_MAP uses on this map and during the
// server cooldown. Off in boss modes, MvM, Attack on Teufort and Dodgeball
// (Slots_ModeAllows).

#define CRUMPKIN_MIN 3
#define CRUMPKIN_MAX 5
#define CRUMPKIN_PER_MAP 3
#define CRUMPKIN_NATIVE "TitanSupply_SpawnCrumpkins"
#define CRUMPKIN_SOUND "items/pumpkin_drop.wav"
#define CRUMPKIN_COLOR "FF8C1A"

static int s_iCrumpkinAt; // GetTime() of the last patch on this server (0 = never)
static int s_iCrumpkinUses; // patches on this map

void Crumpkin_Precache()
{
	PrecacheSound(CRUMPKIN_SOUND);
	s_iCrumpkinUses = 0;
}

static bool Crumpkin_Available()
{
	return GetFeatureStatus(FeatureType_Native, CRUMPKIN_NATIVE) == FeatureStatus_Available;
}

static int Crumpkin_CooldownLeft()
{
	return Cons_CooldownLeft(s_iCrumpkinAt, g_cvCrumpkinCooldown);
}

/** People on RED and BLU, without bots: crits need somebody to fight. */
static bool Crumpkin_EnoughPlayers()
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Cons_IsHuman(i) && GetClientTeam(i) > 1)
		{
			count++;
		}
	}
	return count >= g_cvCrumpkinPlayers.IntValue;
}

/** Refusals before the consume: the Crumpkin Patch is not spent. */
bool Crumpkin_CheckUsable(int client)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
	}
	else if (!Crumpkin_Available())
	{
		Titan_PrintPlain(client, "\x07FF4040Crumpkin Patches are not available on this server right now. The item was not consumed.");
	}
	else if (!Crumpkin_EnoughPlayers())
	{
		Titan_PrintPlain(client, "\x07FF4040A Crumpkin Patch needs at least %d players on the teams, without bots. The item was not consumed.",
			g_cvCrumpkinPlayers.IntValue);
	}
	else if (s_iCrumpkinUses >= CRUMPKIN_PER_MAP)
	{
		Titan_PrintPlain(client, "\x07FF4040This map already had %d Crumpkin Patches. The item was not consumed.", CRUMPKIN_PER_MAP);
	}
	else if (Crumpkin_CooldownLeft() > 0)
	{
		Cons_PrintCooldown(client, "Crumpkin Patch", Crumpkin_CooldownLeft());
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: the crumpkins around the user. False = refund. */
bool Crumpkin_Apply(int client)
{
	if (!IsPlayerAlive(client) || !Crumpkin_Available() || s_iCrumpkinUses >= CRUMPKIN_PER_MAP || Crumpkin_CooldownLeft() > 0)
	{
		return false;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	int thrown = TitanSupply_SpawnCrumpkins(pos, GetRandomInt(CRUMPKIN_MIN, CRUMPKIN_MAX));
	if (thrown < 1)
	{
		return false;
	}
	s_iCrumpkinAt = GetTime();
	s_iCrumpkinUses++;
	EmitSoundToAll(CRUMPKIN_SOUND, client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07%sCrumpkin Patch\x01: %d crumpkin%s with crits, first come, first served!", name, CRUMPKIN_COLOR,
		thrown, thrown == 1 ? "" : "s");
	LogMessage("Crumpkin Patch: %L threw %d crumpkins (%d of %d on this map)", client, thrown, s_iCrumpkinUses, CRUMPKIN_PER_MAP);
	return true;
}
