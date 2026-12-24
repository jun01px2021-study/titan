// titan-cosmetics: how a custom taunt is shown (titantf/titan#1696). It is the
// game's own Kazotsky Kick (item 1157) with another animation set:
//   - the player's model becomes the taunt's model: the class's own body with
//     other animations (scripts/game/taunt_models.py). It must have a mesh, as
//     the game draws hats and skins only on a model that it draws (#1907);
//   - a skin that is a wearable merged onto the body (a robot, Golden, Ice,
//     Silver) stays on, with the body hidden under it as always. A skin with
//     its own skeleton and a prop can't dance: they come off for the dance;
//   - who does not have our files sees the Kazotsky Kick (custom_taunts_viewers.sp);
//   - the active weapon is hidden, and the Kazotsky Kick's music and voice
//     lines are not played.
// Everything is put back the moment the taunt ends, whatever ends it.

#define CT_BASE_TAUNT 1157
#define CT_BASE_MUSIC "music.russian"

enum TauntDanceResult
{
	TauntDance_No,    // the game does not let the player taunt now
	TauntDance_Plain, // the Kazotsky Kick as TF2 shows it
	TauntDance_On
}

static bool s_bDancing[MAXPLAYERS + 1];
/** The skin came off for the dance and goes on again after it. */
static bool s_bSkinOff[MAXPLAYERS + 1];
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

/** Starts the dance. When the player can't be shown dancing, the Kazotsky Kick that it is made of goes on as TF2 has it. */
TauntDanceResult TauntDance_Start(int client, const char[] model)
{
	// Before the taunt: its music message goes out while it starts.
	TauntDance_Mark(client, true);
	Taunt_Execute(client, CT_BASE_TAUNT);
	if (!TF2_IsPlayerInCondition(client, TFCond_Taunting))
	{
		TauntDance_Mark(client, false);
		return TauntDance_No;
	}
	if (g_eSkinMode[client] != SkinMode_None && !TauntDance_SkinDances(client))
	{
		SkinApply_Remove(client);
		s_bSkinOff[client] = true;
	}
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bCustomModelRotates", 1);
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	if (GetEntProp(client, Prop_Send, "m_nModelIndex") != PrecacheModel(model, true) || !TauntStand_Cover(client))
	{
		TauntDance_Stop(client, true);
		return TauntDance_Plain;
	}
	// The Kazotsky Kick walks; these dances stay in place.
	SetEntProp(client, Prop_Send, "m_bAllowMoveDuringTaunt", 0);
	TauntDance_HideWeapon(client);
	return TauntDance_On;
}

/** The skin is a wearable on the player's bones, and it is there: the dance moves it. */
static bool TauntDance_SkinDances(int client)
{
	SkinMode mode = g_eSkinMode[client];
	int worn = EntRefToEntIndex(g_iSkinWearable[client]);
	return mode != SkinMode_CustomModel && mode != SkinMode_Prop && worn > MaxClients && IsValidEntity(worn);
}

/** A player without our files came, or a stand-in is gone: every dancer gets one, else they do the Kazotsky Kick. */
void TauntDance_CoverAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bDancing[client] && IsClientInGame(client) && !TauntStand_Cover(client))
		{
			LogMessage("custom taunts: plain: \"%L\" (no stand-in could be made)", client);
			TauntDance_Stop(client, true);
			SetEntProp(client, Prop_Send, "m_bAllowMoveDuringTaunt", 1);
		}
	}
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
	TauntStand_Remove(client);
	TauntLoadout_Remove(client);
	SetVariantString("");
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 0);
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
	s_iWeapon[client] = INVALID_ENT_REFERENCE;
}

/** The player left: nothing of theirs is there to put back. */
void TauntDance_Forget(int client)
{
	TauntDance_Mark(client, false);
	TauntStand_Remove(client);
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
