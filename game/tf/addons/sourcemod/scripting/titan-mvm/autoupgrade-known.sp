// titan-mvm auto-upgrade: what TF2 said about each upgrade (titantf/titan#1327). Used by autoupgrade-spend.sp.

// What is known of an upgrade for a class, slot and item (s_hAutoKnown).
#define AUTO_KNOWN_BOUGHT 1
#define AUTO_KNOWN_CAPPED 2

static StringMap s_hAutoRefused[MAXPLAYERS + 1];
static StringMap s_hAutoKnown[MAXPLAYERS + 1];
static int s_iKnownCash = -1;   // before the command that TF2 runs now

/** Another player, or another map: nothing is known. */
void AutoKnown_Forget(int client)
{
	delete s_hAutoKnown[client];
}

/** Forgets only what TF2 turned down (a refund or a cap that moved may allow it now). */
void AutoUpgrade_ForgetRefused(int client)
{
	delete s_hAutoRefused[client];
}

/** More cash: forgets only what TF2 may have turned down for its price. A cap is still a cap (#2287). */
void AutoUpgrade_ForgetShort(int client)
{
	if (s_hAutoRefused[client] == null)
	{
		return;
	}
	StringMapSnapshot keys = s_hAutoRefused[client].Snapshot();
	char key[48];
	for (int i = 0; i < keys.Length; i++)
	{
		bool cash = false;
		keys.GetKey(i, key, sizeof(key));
		if (s_hAutoRefused[client].GetValue(key, cash) && cash)
		{
			s_hAutoRefused[client].Remove(key);
		}
	}
	delete keys;
}

/** From AutoCarry_BeforeCommand, before TF2 runs the command. */
void AutoKnown_BeforeCommand(int client)
{
	s_iKnownCash = AutoKnown_CashOf(client);
}

/** After it: upgrades sold at the station open their caps again. */
void AutoKnown_AfterCommand(int client)
{
	if (s_iKnownCash != -1 && AutoKnown_CashOf(client) > s_iKnownCash)
	{
		AutoUpgrade_ForgetRefused(client);
	}
	s_iKnownCash = -1;
}

static int AutoKnown_CashOf(int client)
{
	return client > 0 && IsClientInGame(client) ? AutoUpgrade_Cash(client) : -1;
}

/** Per list, class, item slot, the item in it, and upgrade. */
static void AutoUpgrade_Key(int client, int slot, int index, char[] key, int size)
{
	int item = slot >= 0 && slot <= 2 ? AutoUpgrade_ItemIn(client, slot) : -1;
	FormatEx(key, size, "%d:%d:%d:%d:%d", g_iAutoListGen, view_as<int>(TF2_GetPlayerClass(client)), slot, item, index);
}

bool AutoUpgrade_IsRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		return false;
	}
	char key[48];
	AutoUpgrade_Key(client, slot, index, key, sizeof(key));
	return s_hAutoRefused[client].ContainsKey(key);
}

/** `cash`: more cash may change it. */
void AutoUpgrade_SetRefused(int client, int slot, int index, bool cash)
{
	if (s_hAutoRefused[client] == null)
	{
		s_hAutoRefused[client] = new StringMap();
	}
	char key[48];
	AutoUpgrade_Key(client, slot, index, key, sizeof(key));
	s_hAutoRefused[client].SetValue(key, cash);
	AutoUpgrade_SetKnown(client, slot, index, AutoUpgrade_Known(client, slot, index) | AUTO_KNOWN_CAPPED);
}

/** What was seen of an upgrade on this map, AUTO_KNOWN_* bits: kept when TF2 is asked again. */
int AutoUpgrade_Known(int client, int slot, int index)
{
	int known = 0;
	if (s_hAutoKnown[client] != null)
	{
		char key[48];
		AutoUpgrade_Key(client, slot, index, key, sizeof(key));
		s_hAutoKnown[client].GetValue(key, known);
	}
	return known;
}

void AutoUpgrade_SetKnown(int client, int slot, int index, int known)
{
	if (s_hAutoKnown[client] == null)
	{
		s_hAutoKnown[client] = new StringMap();
	}
	char key[48];
	AutoUpgrade_Key(client, slot, index, key, sizeof(key));
	s_hAutoKnown[client].SetValue(key, known);
}
