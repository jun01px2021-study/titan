// titan-legends: giant robot strength of a legend (#1083). Called once the
// legend has its class, weapons and health (Spawn_Promote), per client, so
// several legends at once each keep their own state.
// - Body: knockback and airblast 0.1 (MvM giants 0.4), blast, bullet and fire
//   damage taken 0.75, move speed 0.6. Health and size stay with scale.sp and
//   sm_spawnlegend (#1081): nothing here sets them.
// - No stun: TFCond_Dazed (stuns, scares) is taken off a legend at once.
// - Enrage: under half its max health the legend gets crits until it dies,
//   with a chat call-out.
// - Weapons: every weapon it holds gets its class's attributes. While
//   tf2x1000 runs (tf2x1000_enabled 1) the weapon first gets the server's own
//   x1000 stats (configs/x1000.default.txt, by defindex, then classname), and
//   the legend's values multiply them, so it beats a normal x1000 player. The
//   list's "takes more damage" stats stay off (Legends_X1000Value, #1464).
// Optional tuning without a rebuild: configs/titan-legends-stats.cfg, read at
// each spawn. Keys are attribute indexes (or names) with values; later blocks
// win: the code defaults, "body", "classes" > "<class>" > "all" / "primary" /
// "secondary" / "melee" / "body", then "legends" > "<legend id>" with the same
// sub-blocks. "enrage" (top level or in a legend block) is the health share
// that starts the enrage, 0 for none.

#define STATS_MAX_ATTRIBS   16
#define STATS_CONFIG        "configs/titan-legends-stats.cfg"
#define STATS_X1000_CONFIG  "configs/x1000.default.txt"
#define STATS_ENRAGE        0.5
#define STATS_RATE_FLOOR    0.1

/** Code defaults (the #1083 table), "index=value" separated by spaces. */
static const char s_sStatsBody[] = "107=0.6 252=0.1 329=0.1 64=0.75 66=0.75 60=0.75";
static const char s_sStatsClassKeys[][] =
{
	"", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer"
};
static const char s_sStatsAll[][] =
{
	"",
	"2=2.0 6=0.5 45=2.0",               // scout
	"2=2.0 90=3.0",                     // sniper
	"2=2.0 6=0.4 97=0.4 4=3.0 103=1.4", // soldier
	"2=2.0 6=0.5 97=0.4 4=3.0",         // demoman
	"2=2.0 6=0.5",                      // medic
	"2=1.75 45=2.0",                    // heavy
	"2=2.0",                            // pyro
	"2=2.0 6=0.5",                      // spy
	"2=2.0 6=0.5 4=3.0"                 // engineer
};
static const char s_sStatsSecondary[][] =
{
	"", "", "6=0.5", "", "", "", "", "6=0.5", "", ""
};
static const char s_sStatsSlotKeys[][] = { "primary", "secondary", "melee" };

/** userid of the legend each client index is strong for (0 = none); color of its chat line. */
static int s_iStrongUserId[MAXPLAYERS + 1];
static bool s_bEnraged[MAXPLAYERS + 1];
static float s_fEnrageAt[MAXPLAYERS + 1];
static char s_sStrongColor[MAXPLAYERS + 1][8];
static int s_iStrongClass[MAXPLAYERS + 1];
static char s_sStrongId[MAXPLAYERS + 1][32];
/** "Legend IV · Name" of the legend (its chat line). */
static char s_sStrongTitle[MAXPLAYERS + 1][128];
/** The weapon (entity reference) each slot last got its values on: a weapon gets them once, never compounded. */
static int s_iDoneWeapon[MAXPLAYERS + 1][3];
static KeyValues s_kvX1000;
static bool s_bX1000Loaded;

/** A list of attribute index/value pairs (a later put of the same index wins). */
enum struct StatsList
{
	int index[STATS_MAX_ATTRIBS];
	float value[STATS_MAX_ATTRIBS];
	int count;

	void Put(int index, float value)
	{
		if (index <= 0)
		{
			return;
		}
		for (int i = 0; i < this.count; i++)
		{
			if (this.index[i] == index)
			{
				this.value[i] = value;
				return;
			}
		}
		if (this.count < STATS_MAX_ATTRIBS)
		{
			this.index[this.count] = index;
			this.value[this.count] = value;
			this.count++;
		}
	}
}

/** The client is a legend this module made strong (and still the same player). */
bool Stats_IsStrong(int client)
{
	return client > 0 && client <= MaxClients && s_iStrongUserId[client] != 0
		&& IsClientInGame(client) && GetClientUserId(client) == s_iStrongUserId[client];
}

static void Stats_ParseDefaults(const char[] text, StatsList list)
{
	char parts[STATS_MAX_ATTRIBS][24];
	int n = ExplodeString(text, " ", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < n; i++)
	{
		int eq = FindCharInString(parts[i], '=');
		if (eq <= 0)
		{
			continue;
		}
		list.Put(StringToInt(parts[i]), StringToFloat(parts[i][eq + 1]));
	}
}

/** The block `section` of the config's current level into `list` (attribute names go by name, at once). */
static void Stats_ReadBlock(KeyValues kv, const char[] section, StatsList list, int entity)
{
	if (kv == null || !kv.JumpToKey(section))
	{
		return;
	}
	if (kv.GotoFirstSubKey(false))
	{
		char key[64];
		do
		{
			kv.GetSectionName(key, sizeof(key));
			float value = kv.GetFloat(NULL_STRING);
			int index = StringToInt(key);
			if (index > 0)
			{
				list.Put(index, value);
			}
			else if (entity > 0)
			{
				TF2Attrib_SetByName(entity, key, value);
			}
		}
		while (kv.GotoNextKey(false));
		kv.GoBack();
	}
	kv.GoBack();
}

/** The override blocks for `sub` (body, all, primary...): the class's, then the legend's. */
static void Stats_ReadOverrides(KeyValues kv, int classType, const char[] legendId, const char[] sub, StatsList list, int entity)
{
	if (kv == null)
	{
		return;
	}
	kv.Rewind();
	if (StrEqual(sub, "body"))
	{
		Stats_ReadBlock(kv, "body", list, entity);
	}
	if (kv.JumpToKey("classes"))
	{
		if (kv.JumpToKey(s_sStatsClassKeys[classType]))
		{
			Stats_ReadBlock(kv, sub, list, entity);
		}
	}
	kv.Rewind();
	if (legendId[0] != '\0' && kv.JumpToKey("legends") && kv.JumpToKey(legendId))
	{
		Stats_ReadBlock(kv, sub, list, entity);
	}
	kv.Rewind();
}

static KeyValues Stats_LoadConfig()
{
	char path[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), STATS_CONFIG);
	if (!FileExists(path))
	{
		return null;
	}
	KeyValues kv = new KeyValues("Stats");
	if (!kv.ImportFromFile(path))
	{
		LogError("titan-legends: %s does not parse; code defaults only", STATS_CONFIG);
		delete kv;
		return null;
	}
	return kv;
}

static bool Stats_X1000On()
{
	ConVar cv = FindConVar("tf2x1000_enabled");
	return cv != null && cv.BoolValue;
}

/** The server's x1000 stats of this weapon (by defindex, else classname), without those that make its holder take more damage. */
static void Stats_ApplyX1000(int weapon)
{
	if (!s_bX1000Loaded)
	{
		s_bX1000Loaded = true;
		char path[PLATFORM_MAX_PATH];
		BuildPath(Path_SM, path, sizeof(path), STATS_X1000_CONFIG);
		s_kvX1000 = new KeyValues("tf2x1000_base_items");
		if (!FileExists(path) || !s_kvX1000.ImportFromFile(path))
		{
			delete s_kvX1000;
		}
	}
	if (s_kvX1000 == null)
	{
		return;
	}
	char key[64];
	s_kvX1000.Rewind();
	IntToString(GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"), key, sizeof(key));
	if (!s_kvX1000.JumpToKey(key))
	{
		GetEntityClassname(weapon, key, sizeof(key));
		if (!s_kvX1000.JumpToKey(key))
		{
			return;
		}
	}
	if (s_kvX1000.GotoFirstSubKey(false))
	{
		int count = 0;
		do
		{
			s_kvX1000.GetSectionName(key, sizeof(key));
			float listed = s_kvX1000.GetFloat(NULL_STRING);
			float value = Legends_X1000Value(key, listed);
			if (value != listed)
			{
				LogMessage("legend x1000 weapon %d: \"%s\" %.0f in the list, set to %.0f (#1464)",
					GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"), key, listed, value);
			}
			TF2Attrib_SetByName(weapon, key, value);
		}
		while (++count < STATS_MAX_ATTRIBS / 2 && s_kvX1000.GotoNextKey(false));
	}
	s_kvX1000.Rewind();
}

/** The legend's values on the weapon: multiplied onto what is there (x1000) when that is positive. */
static void Stats_ApplyWeaponList(int weapon, const StatsList list)
{
	for (int i = 0; i < list.count; i++)
	{
		float value = list.value[i];
		Address existing = TF2Attrib_GetByDefIndex(weapon, list.index[i]);
		if (existing != Address_Null)
		{
			float current = TF2Attrib_GetValue(existing);
			if (current > 0.0)
			{
				value *= current;
			}
		}
		if ((list.index[i] == 6 || list.index[i] == 97) && value < STATS_RATE_FLOOR)
		{
			value = STATS_RATE_FLOOR;
		}
		TF2Attrib_SetByDefIndex(weapon, list.index[i], value);
	}
}

/** One weapon slot of the legend: the x1000 stats, then the class's values (multiplied onto them). */
static void Stats_ApplyWeapon(int client, int slot, KeyValues kv)
{
	int weapon = GetPlayerWeaponSlot(client, slot);
	if (weapon <= MaxClients || !IsValidEntity(weapon))
	{
		return;
	}
	char classname[64];
	GetEntityClassname(weapon, classname, sizeof(classname));
	if (StrContains(classname, "tf_weapon_builder") == 0 || StrContains(classname, "tf_weapon_sapper") == 0)
	{
		return;
	}
	int ref = EntIndexToEntRef(weapon);
	if (s_iDoneWeapon[client][slot] == ref)
	{
		return;
	}
	s_iDoneWeapon[client][slot] = ref;
	if (Stats_X1000On())
	{
		Stats_ApplyX1000(weapon);
	}
	int classType = s_iStrongClass[client];
	StatsList list;
	Stats_ParseDefaults(s_sStatsAll[classType], list);
	if (slot == 1)
	{
		Stats_ParseDefaults(s_sStatsSecondary[classType], list);
	}
	Stats_ReadOverrides(kv, classType, s_sStrongId[client], "all", list, weapon);
	Stats_ReadOverrides(kv, classType, s_sStrongId[client], s_sStatsSlotKeys[slot], list, weapon);
	Stats_ApplyWeaponList(weapon, list);
}

static float Stats_EnrageShare(KeyValues kv, const char[] legendId)
{
	float share = STATS_ENRAGE;
	if (kv == null)
	{
		return share;
	}
	kv.Rewind();
	share = kv.GetFloat("enrage", share);
	if (legendId[0] != '\0' && kv.JumpToKey("legends") && kv.JumpToKey(legendId))
	{
		share = kv.GetFloat("enrage", share);
	}
	kv.Rewind();
	return share;
}

/**
 * Make the legend on `client` a giant robot boss: no stun and the enrage at
 * once; body and weapon attributes on the next frames, one frame for the body
 * and one per weapon slot, so a bad attribute name in a config (tf2attributes
 * throws) stops only that part and never the caller's spawn. Call after its
 * weapons and health are set (it changes neither health nor size).
 */
void Stats_Apply(int client, const Legend legend)
{
	if (!g_bAttrib || client <= 0 || client > MaxClients || !IsClientInGame(client))
	{
		return;
	}
	int classType = legend.classType;
	if (classType < 1 || classType >= sizeof(s_sStatsClassKeys))
	{
		return;
	}
	if (!Stats_IsStrong(client))
	{
		SDKHook(client, SDKHook_OnTakeDamageAlivePost, Stats_OnTakeDamagePost);
	}
	int userid = GetClientUserId(client);
	s_iStrongUserId[client] = userid;
	s_iStrongClass[client] = classType;
	for (int slot = 0; slot < 3; slot++)
	{
		s_iDoneWeapon[client][slot] = INVALID_ENT_REFERENCE;
	}
	strcopy(s_sStrongId[client], sizeof(s_sStrongId[]), legend.id);
	s_bEnraged[client] = false;
	s_fEnrageAt[client] = STATS_ENRAGE;
	Legends_TeamColor(legend, s_sStrongColor[client], sizeof(s_sStrongColor[]));
	Legends_Title(legend, s_sStrongTitle[client], sizeof(s_sStrongTitle[]));
	TF2_RemoveCondition(client, TFCond_Dazed);
	RequestFrame(Stats_FrameBody, userid);
	for (int slot = 0; slot < 3; slot++)
	{
		RequestFrame(Stats_FrameWeapon, userid * 4 + slot);
	}
}

public void Stats_FrameBody(int userid)
{
	int client = GetClientOfUserId(userid);
	if (!g_bAttrib || !Stats_IsStrong(client))
	{
		return;
	}
	KeyValues kv = Stats_LoadConfig();
	s_fEnrageAt[client] = Stats_EnrageShare(kv, s_sStrongId[client]);
	StatsList body;
	Stats_ParseDefaults(s_sStatsBody, body);
	Stats_ReadOverrides(kv, s_iStrongClass[client], s_sStrongId[client], "body", body, client);
	delete kv;
	if (g_bRobotServer && Legends_IsLegend(client))
	{
		// Robot servers: no blast, bullet or fire resistance, its health is what players hit (#1294).
		body.Put(64, 1.0);
		body.Put(66, 1.0);
		body.Put(60, 1.0);
	}
	for (int i = 0; i < body.count; i++)
	{
		TF2Attrib_SetByDefIndex(client, body.index[i], body.value[i]);
	}
}

public void Stats_FrameWeapon(int data)
{
	int client = GetClientOfUserId(data / 4);
	if (!g_bAttrib || !Stats_IsStrong(client) || !IsPlayerAlive(client))
	{
		return;
	}
	KeyValues kv = Stats_LoadConfig();
	Stats_ApplyWeapon(client, data % 4, kv);
	delete kv;
}

/** The legend on `client` is gone (killed, despawned, leaving): its crits and hook go too. */
void Stats_Clear(int client)
{
	if (client <= 0 || client > MaxClients || s_iStrongUserId[client] == 0)
	{
		return;
	}
	if (Stats_IsStrong(client))
	{
		SDKUnhook(client, SDKHook_OnTakeDamageAlivePost, Stats_OnTakeDamagePost);
		if (IsPlayerAlive(client))
		{
			TF2_RemoveCondition(client, TFCond_CritCanteen);
		}
	}
	s_iStrongUserId[client] = 0;
	s_bEnraged[client] = false;
}

/** Map end: no legend is strong any more (a human keeps its userid across the change). */
void Stats_Reset()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Stats_Clear(client);
	}
}

/** Max health as the game reports it (attributes and any admin override included), 0 when unknown. */
static int Stats_MaxHealth(int client)
{
	int resource = GetPlayerResourceEntity();
	if (resource <= MaxClients || !HasEntProp(resource, Prop_Send, "m_iMaxHealth"))
	{
		return 0;
	}
	return GetEntProp(resource, Prop_Send, "m_iMaxHealth", _, client);
}

public void Stats_OnTakeDamagePost(int victim, int attacker, int inflictor, float damage, int damagetype)
{
	if (s_bEnraged[victim] || s_fEnrageAt[victim] <= 0.0 || !Stats_IsStrong(victim) || !IsPlayerAlive(victim))
	{
		return;
	}
	int max = Stats_MaxHealth(victim);
	if (max <= 0 || float(GetClientHealth(victim)) >= float(max) * s_fEnrageAt[victim])
	{
		return;
	}
	s_bEnraged[victim] = true;
	TF2_AddCondition(victim, TFCond_CritCanteen, TFCondDuration_Infinite);
	PrintToChatAll("\x07%s%s\x01 is enraged: crits until it falls!", s_sStrongColor[victim], s_sStrongTitle[victim]);
}

/** No stun or scare on a legend. */
public void TF2_OnConditionAdded(int client, TFCond condition)
{
	if (condition == TFCond_Dazed && Stats_IsStrong(client))
	{
		TF2_RemoveCondition(client, TFCond_Dazed);
	}
}
