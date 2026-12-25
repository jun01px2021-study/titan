// titan-merchants: now and then a merchant calls in a supply drop. It is an
// ordinary one of titan-supply, with its loot, limits and announcement; nothing
// is made here. A player has one chance a map, and a map has one drop at most.

#define DROP_PLAYERS 6 // humans on the server, as for the drops titan-supply sends itself

static ArrayList s_Rolled; // Steam account ids that had their chance on this map
static bool s_Done;

void Drop_Init()
{
	s_Rolled = new ArrayList();
}

void Drop_MapStart()
{
	s_Rolled.Clear();
	s_Done = false;
}

/** True when his supply drop is on its way. */
bool Drop_Roll(int who, int client)
{
	int account = GetSteamAccountID(client);
	if (s_Done || account == 0 || s_Rolled.FindValue(account) != -1)
	{
		return false;
	}
	s_Rolled.Push(account);
	if (GetURandomFloat() >= g_cvDrop.FloatValue)
	{
		return false;
	}
	char why[64];
	if (!Drop_Call(why, sizeof(why)))
	{
		LogMessage("[merchants] %s wanted to call in a supply drop: %s", g_sMerchantName[who], why);
		return false;
	}
	s_Done = true;
	LogMessage("[merchants] %s called in a supply drop for \"%L\"", g_sMerchantName[who], client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintNamed(0, "\x01%s%s%s called in a supply drop for %s.", TITAN_COLOR_GOLD, g_sMerchantName[who], TITAN_COLOR_DEFAULT, name);
	return true;
}

static bool Drop_Call(char[] why, int maxlen)
{
	if (TitanNoPay_Is())
	{
		strcopy(why, maxlen, "this server pays nothing");
		return false;
	}
	if (Titan_CountPlayers() < DROP_PLAYERS)
	{
		strcopy(why, maxlen, "too few players");
		return false;
	}
	if (GetFeatureStatus(FeatureType_Native, "TitanSupply_CallDrop") != FeatureStatus_Available
		|| GetFeatureStatus(FeatureType_Native, "TitanSupply_DropReady") != FeatureStatus_Available)
	{
		strcopy(why, maxlen, "titan-supply is not loaded");
		return false;
	}
	if (!TitanSupply_DropReady())
	{
		strcopy(why, maxlen, "none can come now");
		return false;
	}
	TitanSpotOptions opt;
	opt.Init();
	opt.cover = TitanSpotCover_Outdoor;
	opt.remember = false;
	float spots[1][3];
	TitanSpotSource sources[1];
	if (TitanSpots_Find(spots, sources, opt) < 1)
	{
		strcopy(why, maxlen, "no free spot under open sky");
		return false;
	}
	if (!TitanSupply_CallDrop(spots[0]))
	{
		strcopy(why, maxlen, "titan-supply refused it");
		return false;
	}
	return true;
}
