// titan-consumables: the Giftapult (titantf/titan#276, #1351), a shop
// consumable that fires a gift at another player on the server, like TF2's
// Giftapult. The API does the giving (apps/server store/giftapult.ts): it picks
// a random other player with a titan.tf account on this server (never the
// user, never a bot) and grants one chest from the Stack of Chests roll as the
// user's gift. This plugin gates the slot, waits for the server's result
// (server-side: never refunded as undelivered), drops the present on its
// catcher with confetti and announces it in chat. When nobody can receive it
// the API refuses it (NO_GIFT_RECIPIENT) and the unit is not spent.
// Blocked modes (Slots_ModeAllows): the shared-cheat rules of the other
// celebration items, so not in MvM, Attack on Teufort, Dodgeball or special
// modes (boss modes, Slender Fortress and the like).

#define GIFTAPULT_CONFETTI "bday_confetti"
#define GIFTAPULT_HORN "Game.HappyBirthdayNoiseMaker"
#define GIFTAPULT_COLOR "E8423A"

/** Runs on every map start (Globals_OnMapStart). */
void Giftapult_Precache()
{
	PrecacheScriptSound(GIFTAPULT_HORN);
	Titan_PrecacheParticle(GIFTAPULT_CONFETTI);
}

/** Real players other than `client` who could catch the gift (no bots, SourceTV or replay). */
static int Giftapult_CountCatchers(int client)
{
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i != client && IsClientInGame(i) && !IsFakeClient(i) && !IsClientSourceTV(i) && !IsClientReplay(i))
		{
			count++;
		}
	}
	return count;
}

/** Refusal before the consume: nobody else here, so the Giftapult is not spent. */
bool Giftapult_CheckUsable(int client)
{
	if (Giftapult_CountCatchers(client) == 0)
	{
		Titan_PrintPlain(client, "\x07FF4040Nobody else is on this server to catch your gift. The item was not consumed.");
		return false;
	}
	return true;
}

/** The API's refusal when no other player here has a titan.tf account. True = handled. */
bool Giftapult_ShowFailure(int client, const char[] code)
{
	if (!StrEqual(code, "NO_GIFT_RECIPIENT"))
	{
		return false;
	}
	Titan_PrintPlain(client, "\x07FF4040Nobody else on this server can receive a gift right now (they need a titan.tf account). The item was not consumed.");
	return true;
}

/** Confetti and a party horn where the present lands. */
static void Giftapult_Burst(int client)
{
	if (!IsPlayerAlive(client))
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	pos[2] += 60.0;
	if (Cons_CanSpawnEntity())
	{
		Cons_Particle(pos, GIFTAPULT_CONFETTI, 3.0);
	}
	EmitGameSoundToAll(GIFTAPULT_HORN, SOUND_FROM_WORLD, SND_NOFLAGS, -1, pos);
}

/** "Legendary Chest" from a granted item (the chest items are named by their rarity). */
static void Giftapult_GiftName(JSONObject granted, char[] gift, int maxlen, char[] color, int colorLen)
{
	char name[96], quality[24];
	granted.GetString("name", name, sizeof(name));
	granted.GetString("quality", quality, sizeof(quality));
	Titan_RemoveHexColors(name, sizeof(name));
	Cons_RarityColor(quality, color, colorLen);
	if (StrContains(name, quality, false) == 0)
	{
		strcopy(gift, maxlen, name);
	}
	else
	{
		Format(gift, maxlen, "%s %s", quality, name);
	}
}

/**
 * The applied Giftapult's result on the giver's side: the present lands on its
 * catcher and everyone hears who got what. False = not a Giftapult.
 */
bool Giftapult_Announce(int client, const char[] fn, JSONArray grants)
{
	if (!StrEqual(fn, GIFTAPULT_FUNCTION))
	{
		return false;
	}
	char giver[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, giver, sizeof(giver));
	if (grants == null || grants.Length == 0)
	{
		LogError("Giftapult: the applied consume of %L came back without its gift", client);
		return true;
	}
	char steamId[24], gift[128], color[8];
	JSONObject granted = view_as<JSONObject>(grants.Get(0));
	granted.GetString("steamId", steamId, sizeof(steamId));
	Giftapult_GiftName(granted, gift, sizeof(gift), color, sizeof(color));
	delete granted;
	int target = TitanAPI_FindClientBySteamId64(steamId);
	EmitGameSoundToAll(GIFTAPULT_HORN, client);
	if (Cons_IsValid(target))
	{
		char catcher[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(target, catcher, sizeof(catcher));
		Titan_PrintPlainAll("%s fired a \x07%sGiftapult\x01 at %s: a \x07%s%s\x01!", giver, GIFTAPULT_COLOR, catcher, color, gift);
		Giftapult_Burst(target);
		LogMessage("Giftapult: %L gave %s to %L", client, gift, target);
		return true;
	}
	// The catcher left after the API picked them: the gift is in their inventory anyway.
	Titan_PrintPlainAll("%s fired a \x07%sGiftapult\x01: a \x07%s%s\x01 flew to a player who just left!", giver, GIFTAPULT_COLOR, color, gift);
	LogMessage("Giftapult: %L gave %s to %s (not in game)", client, gift, steamId);
	return true;
}

/** `store.gift` notice of a Giftapult that hit this player. False = another source. */
bool Giftapult_OnGift(int client, JSONObject data)
{
	char source[32];
	if (data == null || !data.HasKey("item") || !data.GetString("source", source, sizeof(source))
		|| !StrEqual(source, GIFTAPULT_FUNCTION))
	{
		return false;
	}
	char from[64], gift[128], color[8];
	if (!data.GetString("from", from, sizeof(from)) || from[0] == '\0')
	{
		strcopy(from, sizeof(from), "Someone");
	}
	Titan_RemoveHexColors(from, sizeof(from));
	JSONObject item = view_as<JSONObject>(data.Get("item"));
	Giftapult_GiftName(item, gift, sizeof(gift), color, sizeof(color));
	delete item;
	Titan_PrintNamed(client, "\x01%s's Giftapult hit you! You have received: \x07%s%s", from, color, gift);
	return true;
}
