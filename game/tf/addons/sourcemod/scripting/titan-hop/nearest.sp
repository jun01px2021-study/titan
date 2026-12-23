// titan-hop: nearest regions first (titantf/titan#957). The player's country
// and continent (GeoIP, the database titan-api and titan-chat already read)
// pick the website's server region codes, nearest first. Recommended and
// By mode sort their rows by that list and keep the website's order (most
// players, then free slots) inside one region. A player GeoIP cannot place
// (LAN, unknown address) keeps the website's order: this server's region
// first.

/** ";HK;SEA;AU;" per player; "" = not looked up yet, ";" = no place known. */
static char s_sNear[MAXPLAYERS + 1][64];

void Nearest_ResetClient(int client)
{
	s_sNear[client][0] = '\0';
}

/** The player's region list, looked up once per connection. */
static void Nearest_Load(int client)
{
	if (s_sNear[client][0] != '\0')
	{
		return;
	}
	strcopy(s_sNear[client], sizeof(s_sNear[]), ";");
	char ip[64], country[3], continent[3];
	if (!GetClientIP(client, ip, sizeof(ip)) || !GeoipCode2(ip, country))
	{
		return;
	}
	if (!GeoipContinentCode(ip, continent))
	{
		continent[0] = '\0';
	}
	Nearest_ForPlace(country, continent, s_sNear[client], sizeof(s_sNear[]));
}

/** The player's regions nearest first, ";HK;SEA;AU;"; ";" when the place is not known. */
void Nearest_List(int client, char[] out, int maxlen)
{
	Nearest_Load(client);
	strcopy(out, maxlen, s_sNear[client]);
}

/** True when `code` is in a ";A;B;" list. */
static bool Nearest_InList(const char[] list, const char[] code)
{
	char needle[8];
	Format(needle, sizeof(needle), ";%s;", code);
	return StrContains(list, needle, false) != -1;
}

/**
 * Server regions (the website's GAME_SERVER_REGIONS) nearest first for a
 * country and its continent. Southeast Asia, the British Isles, Russia and
 * the Middle East differ from the rest of their continent.
 */
static void Nearest_ForPlace(const char[] country, const char[] continent, char[] out, int maxlen)
{
	if (Nearest_InList(";BN;ID;KH;LA;MM;MY;PH;SG;TH;TL;VN;", country))
	{
		strcopy(out, maxlen, ";SEA;HK;AU;");
	}
	else if (Nearest_InList(";GB;IE;IM;JE;GG;", country))
	{
		strcopy(out, maxlen, ";UK;EU;RU;US;");
	}
	else if (Nearest_InList(";RU;BY;KZ;", country))
	{
		strcopy(out, maxlen, ";RU;EU;UK;");
	}
	else if (Nearest_InList(";AE;AM;AZ;BH;CY;GE;IL;IQ;IR;JO;KW;LB;OM;PS;QA;SA;SY;TR;YE;", country))
	{
		strcopy(out, maxlen, ";EU;UK;RU;");
	}
	else if (StrEqual(continent, "AS"))
	{
		strcopy(out, maxlen, ";HK;SEA;AU;");
	}
	else if (StrEqual(continent, "OC"))
	{
		strcopy(out, maxlen, ";AU;SEA;HK;");
	}
	else if (StrEqual(continent, "EU") || StrEqual(continent, "AF"))
	{
		strcopy(out, maxlen, ";EU;UK;RU;");
	}
	else if (StrEqual(continent, "NA"))
	{
		strcopy(out, maxlen, ";US;BR;EU;UK;");
	}
	else if (StrEqual(continent, "SA"))
	{
		strcopy(out, maxlen, ";BR;US;");
	}
}

/** 0 for the player's nearest region, 1 the next..., HOP_NEAR_OTHER for the rest. */
int Nearest_Rank(int client, const char[] region)
{
	Nearest_Load(client);
	char needle[24];
	Format(needle, sizeof(needle), ";%s;", region);
	int at = StrContains(s_sNear[client], needle, false);
	if (region[0] == '\0' || at == -1)
	{
		return HOP_NEAR_OTHER;
	}
	int rank = 0;
	for (int i = 0; i < at; i++)
	{
		if (s_sNear[client][i] == ';')
		{
			rank++;
		}
	}
	return rank;
}
