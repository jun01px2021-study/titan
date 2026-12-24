// titan-cosmetics: the prop of a taunt under a statue skin, Golden, Ice or Silver
// (titantf/titan#1572). It has the skin's tint, as the hats have, and no copy: no
// new entity, so there are never two props, and its animation, sound and particles
// are the game's own.
//
// TF2 makes a prop in one of two ways:
//  - As an entity of its own, a `tf_taunt_prop` that stands by the player (a chair,
//    a table, the Yeti). It has no owner: it is made where the player stands, in the
//    frame the taunt starts, and that tells whose it is. Tinted here.
//  - As the weapon in the hands, which every player's game draws with the model of
//    the prop (a guitar, a scooter). The weapon has the tint already (skin_weapons.sp).
//    One that is gold by itself has none, so it gets it for the length of the taunt.
//
// The tint goes when the skin does (a disguise, a cloak, death, another skin, "Skin
// Covers Weapons" off), and the game takes the prop away with the taunt. Each player
// of a partner taunt has the look of their own skin.

/** Farthest a prop's player can have moved from it in the one frame, in units, squared. */
#define SKIN_TAUNT_NEAR 1024.0
/** Every prop of a taunt item is in this folder of its models; the outlines other plugins make of the same class are not. */
#define SKIN_TAUNT_DIR "player/items/"
/** For sm_golden_check: Yeti Smash has a prop of its own, Flying Colors draws the weapon as a flag. All nine classes can do both. */
#define SKIN_TAUNT_TEST_PROP 1183
#define SKIN_TAUNT_TEST_WEAPON 31521

/** The prop that stands by the player: the last one the game made for them. */
static int s_iProp[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
/** The taunts the log has named on this map, by skin. */
static StringMap s_hLogged;

void SkinTaunt_OnMapStart()
{
	delete s_hLogged;
	s_hLogged = new StringMap();
}

void SkinTaunt_Reset(int client)
{
	s_iProp[client] = INVALID_ENT_REFERENCE;
}

void SkinTaunt_OnCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "tf_taunt_prop"))
	{
		RequestFrame(Frame_SkinTauntProp, EntIndexToEntRef(entity));
	}
}

/** The player does the taunt of an item now. */
bool SkinTaunt_Is(int client)
{
	if (!TF2_IsPlayerInCondition(client, TFCond_Taunting))
	{
		return false;
	}
	int item = SkinTaunt_Item(client);
	return item != 0 && item != 0xFFFF;
}

static int SkinTaunt_Item(int client)
{
	return GetEntProp(client, Prop_Send, "m_iTauntItemDefIndex") & 0xFFFF;
}

/** A frame after a prop was made: it has its model and its place, and the taunt is on. */
public void Frame_SkinTauntProp(int ref)
{
	int prop = EntRefToEntIndex(ref);
	if (prop <= MaxClients || GetEntPropEnt(prop, Prop_Data, "m_hMoveParent") != -1)
	{
		return;
	}
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(prop, Prop_Data, "m_ModelName", model, sizeof(model));
	if (StrContains(model, SKIN_TAUNT_DIR, false) == -1)
	{
		return;
	}
	float place[3], origin[3], near = SKIN_TAUNT_NEAR;
	GetEntPropVector(prop, Prop_Data, "m_vecAbsOrigin", place);
	int owner = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || !SkinTaunt_Is(client))
		{
			continue;
		}
		GetClientAbsOrigin(client, origin);
		float away = GetVectorDistance(place, origin, true);
		if (away < near)
		{
			near = away;
			owner = client;
		}
	}
	if (owner == 0)
	{
		return;
	}
	s_iProp[owner] = ref;
	if (SkinWeapons_Covers(owner))
	{
		SkinTaunt_Put(owner, SkinStatue_Kind(owner));
	}
}

/** The prop that stands by the player looks like the statue `kind`. */
void SkinTaunt_Put(int client, int kind)
{
	int prop = EntRefToEntIndex(s_iProp[client]);
	if (prop > MaxClients)
	{
		SkinCopy_Tint(prop, kind);
	}
}

/** The prop is as the game made it. */
void SkinTaunt_Remove(int client)
{
	int prop = EntRefToEntIndex(s_iProp[client]);
	if (prop > MaxClients)
	{
		SetEntityRenderColor(prop, 255, 255, 255, 255);
	}
}

/** A taunt started a moment ago under a statue skin: the log says once per map, taunt and skin what it looks like. */
void SkinTaunt_Log(int client)
{
	if (s_hLogged == null || !SkinTaunt_Is(client))
	{
		return;
	}
	int kind = SkinStatue_Kind(client), item = SkinTaunt_Item(client);
	char key[32];
	FormatEx(key, sizeof(key), "%d %d %d", kind, item, Skin_ClassIndex(client));
	if (!s_hLogged.SetValue(key, 1, false))
	{
		return;
	}
	char text[PLATFORM_MAX_PATH];
	int thing = EntRefToEntIndex(s_iProp[client]);
	bool own = thing > MaxClients;
	if (own)
	{
		GetEntPropString(thing, Prop_Data, "m_ModelName", text, sizeof(text));
		Format(text, sizeof(text), "its own prop %s", text[FindCharInString(text, '/', true) + 1]);
	}
	else
	{
		thing = SkinWeapons_Active(client);
		strcopy(text, sizeof(text), "the weapon in the hands");
	}
	int color[4];
	if (thing != -1)
	{
		GetEntityRenderColor(thing, color[0], color[1], color[2], color[3]);
	}
	bool tinted = color[0] == g_iStatueTint[kind][0] && color[1] == g_iStatueTint[kind][1] && color[2] == g_iStatueTint[kind][2];
	LogMessage("%s skin: a taunting %s, %s, taunt item %d: %s is %s.", g_sStatueSkin[kind], IsFakeClient(client) ? "bot" : "player",
		g_sClassNames[Skin_ClassIndex(client)], item, text, tinted ? "in the skin's tint" : "NOT in the skin's tint");
}

/** For the check commands: a bot does a taunt, every other one with a prop of its own. */
public Action Timer_SkinTauntTest(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && IsClientInGame(client) && IsPlayerAlive(client) && SkinApply_LeavesStatue(client))
	{
		Taunt_Execute(client, Skin_ClassIndex(client) % 2 == 0 ? SKIN_TAUNT_TEST_PROP : SKIN_TAUNT_TEST_WEAPON);
	}
	return Plugin_Stop;
}
