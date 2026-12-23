// titan-cosmetics: how a custom taunt is shown (titantf/titan#1696). It is the
// game's own Kazotsky Kick (item 1157) with another animation set:
//   - the player's model becomes the taunt's model. It holds only animations,
//     on the skeleton of the class, and no mesh;
//   - the class's own body is a wearable merged onto it, so the player still
//     looks like themselves, hats and all. A skin that is already a merged
//     wearable (SkinMode_BoneMerge) stays and is that body;
//   - the active weapon is hidden, and the Kazotsky Kick's music and voice
//     lines are not played.
// Everything is put back the moment the taunt ends, whatever ends it.

#define CT_BASE_TAUNT 1157
#define CT_BASE_MUSIC "music.russian"

static bool s_bDancing[MAXPLAYERS + 1];
/** The skin came off for the dance and goes on again after it. */
static bool s_bSkinOff[MAXPLAYERS + 1];
static int s_iBody[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iWeapon[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static RenderMode s_eWeaponMode[MAXPLAYERS + 1];
/** Players who dance now: the sound hook runs only for them. */
static int s_iDancers;

void TauntDance_Init()
{
	HookUserMessage(GetUserMessageId("PlayerTauntSoundLoopStart"), TauntDance_OnMusic, true);
}

/** For game/tests/custom-taunts-test.sp. */
stock bool TauntDance_Active(int client)
{
	return s_bDancing[client];
}

static void TauntDance_Mark(int client, bool dancing)
{
	if (s_bDancing[client] == dancing)
	{
		return;
	}
	s_bDancing[client] = dancing;
	s_iDancers += dancing ? 1 : -1;
	if (dancing && s_iDancers == 1)
	{
		AddNormalSoundHook(TauntDance_OnSound);
	}
	else if (!dancing && s_iDancers == 0)
	{
		RemoveNormalSoundHook(TauntDance_OnSound);
	}
}

/** Starts the dance, with an Unusual taunt effect or 0; false when the game does not let the player taunt now. */
bool TauntDance_Start(int client, const char[] model, int effect)
{
	// Before the taunt: its music message goes out while it starts.
	TauntDance_Mark(client, true);
	Taunt_Execute(client, CT_BASE_TAUNT, effect);
	if (!TF2_IsPlayerInCondition(client, TFCond_Taunting))
	{
		TauntDance_Mark(client, false);
		return false;
	}
	if (g_eSkinMode[client] != SkinMode_BoneMerge)
	{
		if (g_eSkinMode[client] != SkinMode_None)
		{
			SkinApply_Remove(client);
			s_bSkinOff[client] = true;
		}
		if (!TauntDance_GiveBody(client))
		{
			TauntDance_End(client);
			return false;
		}
	}
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bCustomModelRotates", 1);
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	// The Kazotsky Kick walks; these dances stay in place.
	SetEntProp(client, Prop_Send, "m_bAllowMoveDuringTaunt", 0);
	TauntDance_HideWeapon(client);
	return true;
}

static bool TauntDance_GiveBody(int client)
{
	char path[PLATFORM_MAX_PATH];
	TFClassType class = TF2_GetPlayerClass(client);
	FormatEx(path, sizeof(path), "models/player/%s.mdl", class == TFClass_DemoMan ? "demo" : g_sClassKeys[class]);
	int index = PrecacheModel(path, true);
	int body = index > 0 ? SkinApply_GiveWearable(client, index) : -1;
	if (body == -1)
	{
		return false;
	}
	// The same parts as the player: a hat can hide the class's own cap.
	SetEntProp(body, Prop_Send, "m_nBody", GetEntProp(client, Prop_Send, "m_nBody"));
	s_iBody[client] = EntIndexToEntRef(body);
	return true;
}

static void TauntDance_HideWeapon(int client)
{
	int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	if (weapon <= MaxClients || !IsValidEntity(weapon))
	{
		return;
	}
	s_iWeapon[client] = EntIndexToEntRef(weapon);
	s_eWeaponMode[client] = GetEntityRenderMode(weapon);
	SetEntityRenderMode(weapon, RENDER_NONE);
}

/** Ends the taunt itself; the rest goes back as with any other end. */
void TauntDance_End(int client)
{
	if (s_bDancing[client])
	{
		TF2_RemoveCondition(client, TFCond_Taunting);
		TauntDance_Stop(client, true);
	}
}

/** The taunt ended: the look from before goes back. `skin` puts the skin on again. */
void TauntDance_Stop(int client, bool skin)
{
	if (!s_bDancing[client])
	{
		return;
	}
	TauntDance_Mark(client, false);
	SetVariantString("");
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 0);
	int body = EntRefToEntIndex(s_iBody[client]);
	if (body > MaxClients && IsValidEntity(body))
	{
		TF2_RemoveWearable(client, body);
	}
	int weapon = EntRefToEntIndex(s_iWeapon[client]);
	if (weapon > MaxClients && IsValidEntity(weapon))
	{
		SetEntityRenderMode(weapon, s_eWeaponMode[client]);
	}
	bool putOn = s_bSkinOff[client];
	TauntDance_Clear(client);
	if (putOn && skin && IsPlayerAlive(client))
	{
		SkinApply_Refresh(client, false);
	}
}

static void TauntDance_Clear(int client)
{
	s_bSkinOff[client] = false;
	s_iBody[client] = INVALID_ENT_REFERENCE;
	s_iWeapon[client] = INVALID_ENT_REFERENCE;
}

/** The player left: nothing of theirs is there to put back. */
void TauntDance_Forget(int client)
{
	TauntDance_Mark(client, false);
	TauntDance_Clear(client);
}

public Action TauntDance_OnMusic(UserMsg msg, BfRead bf, const int[] players, int playersNum, bool reliable, bool init)
{
	int client = bf.ReadByte();
	char sound[PLATFORM_MAX_PATH];
	bf.ReadString(sound, sizeof(sound));
	bool ours = client > 0 && client <= MaxClients && s_bDancing[client] && StrEqual(sound, CT_BASE_MUSIC);
	return ours ? Plugin_Handled : Plugin_Continue;
}

/** The dancer makes no other sound during the dance: the Kazotsky Kick has shouts and steps of its own. */
public Action TauntDance_OnSound(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH],
	int &entity, int &channel, float &volume, int &level, int &pitch, int &flags,
	char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (entity > 0 && entity <= MaxClients && s_bDancing[entity])
	{
		return Plugin_Handled;
	}
	return Plugin_Continue;
}
