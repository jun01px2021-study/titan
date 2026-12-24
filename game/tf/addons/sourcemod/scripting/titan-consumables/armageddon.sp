// titan-consumables: Armageddon (titantf/titan#267), the map-wide Nuke. It is
// launched by nuke.sp and shares all of the Nuke's rules: aim, siren, delay,
// who is hit, the kill feed, the game modes and the server cooldown
// (titan_consumables_nuke_cooldown), so a Nuke, a Dud Nuke and an Armageddon
// block each other. What differs:
//   blast    every enemy player, building and boss on the map, at any distance
//   fallout  twice the Nuke's radius, twice its damage, for 10 seconds (the
//            ARMAGEDDON_FALLOUT numbers in nuke.sp)
//   looks    more explosions near players all over the map
// It waits for the server's answer (Results_WaitsForResult); an undelivered
// one is refunded.

#define ARMAGEDDON_EXPLOSIONS 5 // with the one where it was aimed
#define ARMAGEDDON_SPACING 1200.0

/** Refusals before the consume (the shared cooldown is checked in slots.sp): the item is not spent. */
bool Armageddon_CheckUsable(int client)
{
	if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
		return false;
	}
	return true;
}

/** Tell everyone what is coming, at the launch. */
void Armageddon_Announce(int client)
{
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s launched \x07FF4040Armageddon\x01! In %d seconds it hits every enemy on the map.", name, RoundToFloor(NUKE_DELAY));
	LogMessage("Armageddon: launched by %L", client);
}

/**
 * The other explosions, near living players and ARMAGEDDON_SPACING apart. Looks
 * only, and they are left out when the server is short of entities. Runs before
 * the blast, while the players are still alive.
 */
void Armageddon_Explosions(const float aimed[3])
{
	float spots[ARMAGEDDON_EXPLOSIONS][3];
	spots[0] = aimed;
	int count = 1;
	float pos[3];
	for (int client = 1; client <= MaxClients && count < ARMAGEDDON_EXPLOSIONS; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client))
		{
			continue;
		}
		GetClientAbsOrigin(client, pos);
		bool apart = true;
		for (int i = 0; i < count && apart; i++)
		{
			apart = GetVectorDistance(pos, spots[i]) >= ARMAGEDDON_SPACING;
		}
		if (!apart)
		{
			continue;
		}
		if (!Cons_HasRoom())
		{
			return;
		}
		spots[count++] = pos;
		Nuke_Explode(pos);
	}
}
