// titan-mvm auto-upgrade: what TF2 said about each upgrade (titantf/titan#1327). Used by autoupgrade-spend.sp.

// What is known of an upgrade for a class, slot and item (s_hAutoKnown).
#define AUTO_KNOWN_BOUGHT 1
#define AUTO_KNOWN_CAPPED 2

static StringMap s_hAutoRefused[MAXPLAYERS + 1];
static StringMap s_hAutoKnown[MAXPLAYERS + 1];

/** Another player, or another map: nothing is known. */
void AutoKnown_Forget(int client)
{
	delete s_hAutoKnown[client];
}

/** Forgets only what TF2 turned down (more cash: a refund or a cap that moved may allow it now). */
void AutoUpgrade_ForgetRefused(int client)
{
	delete s_hAutoRefused[client];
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

void AutoUpgrade_SetRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		s_hAutoRefused[client] = new StringMap();
	}
	char key[48];
	AutoUpgrade_Key(client, slot, index, key, sizeof(key));
	s_hAutoRefused[client].SetValue(key, true);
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
