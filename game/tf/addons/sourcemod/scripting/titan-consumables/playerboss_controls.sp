// titan-consumables: the buttons of a player boss (#1904): which button uses
// which power, the list of them on the boss's screen, the third person view, the
// boss's animations and sounds in place of the class's own, and the kill icons.

#define PLAYERBOSS_KEYS 4
#define PLAYERBOSS_GESTURE_EVENT 20 // PLAYERANIMEVENT_CUSTOM_GESTURE

static const int s_iKeyButton[PLAYERBOSS_KEYS - 1] = { IN_ATTACK2, IN_RELOAD, IN_ATTACK3 }; // the last key is TF2's action key
static const char s_sKeyName[PLAYERBOSS_KEYS][] = { "Right click", "R", "Middle mouse", "H" };
static Handle s_hKeyHud;
static Handle s_hKeySequence; // CTFPlayer::PlaySpecificSequence
static int s_iKeyHeld;
static int s_iKeyView;        // the forced third person view the player had before
static bool s_bKeyBody;       // the view and the sound hook are on

void PlayerBossKeys_Init()
{
	s_hKeyHud = CreateHudSynchronizer();
	HookEvent("player_hurt", PlayerBoss_OnPlayerHurt);
	HookEvent("player_death", PlayerBoss_OnKill, EventHookMode_Pre);
	GameData conf = new GameData("tf2.titan");
	if (conf == null)
	{
		LogError("Player boss: gamedata tf2.titan is missing, the bosses have no animations of their own");
		return;
	}
	StartPrepSDKCall(SDKCall_Player);
	if (PrepSDKCall_SetFromConf(conf, SDKConf_Signature, "CTFPlayer::PlaySpecificSequence"))
	{
		PrepSDKCall_AddParameter(SDKType_String, SDKPass_Pointer);
		s_hKeySequence = EndPrepSDKCall();
	}
	delete conf;
}

/** The boss is there: the Horsemann and Merasmus see themselves, and lose the voice and steps of the class. */
void PlayerBossKeys_Begin(int client)
{
	s_iKeyHeld = GetClientButtons(client); // a button still held from before is no press
	s_bKeyBody = g_iPBossRow == PLAYERBOSS_HORSEMANN || g_iPBossRow == PLAYERBOSS_MERASMUS;
	if (s_bKeyBody)
	{
		s_iKeyView = GetEntProp(client, Prop_Send, "m_nForceTauntCam");
		PlayerBossKeys_View(client, 1);
		AddNormalSoundHook(PlayerBoss_OnSound);
	}
}

/** Every way out; `client` is 0 when the player left. */
void PlayerBossKeys_End(int client)
{
	if (s_bKeyBody)
	{
		RemoveNormalSoundHook(PlayerBoss_OnSound);
	}
	if (client != 0)
	{
		ClearSyncHud(client, s_hKeyHud);
		if (s_bKeyBody)
		{
			PlayerBossKeys_View(client, s_iKeyView);
		}
	}
	s_bKeyBody = false;
}

static void PlayerBossKeys_View(int client, int on)
{
	SetVariantInt(on);
	AcceptEntityInput(client, "SetForcedTauntCam");
}

/* --------------------------------- buttons -------------------------------- */

/** The power on a key: 0 right click, 1 reload, 2 middle mouse, 3 the action key. */
static PlayerBossPower PlayerBossKeys_Power(int key)
{
	static const PlayerBossPower merasmus[PLAYERBOSS_KEYS] =
	{
		PlayerBossPower_Bomb, PlayerBossPower_Hellfire, PlayerBossPower_BombStorm, PlayerBossPower_Teleport
	};
	static const PlayerBossPower saxton[PLAYERBOSS_KEYS] = // right click is his other fist
	{
		PlayerBossPower_None, PlayerBossPower_Leap, PlayerBossPower_None, PlayerBossPower_Shockwave
	};
	switch (g_iPBossRow)
	{
		case PLAYERBOSS_MERASMUS: return merasmus[key];
		case PLAYERBOSS_HORSEMANN: return key == 0 || key == PLAYERBOSS_KEYS - 1 ? PlayerBossPower_Boo : PlayerBossPower_None;
		case PLAYERBOSS_SAXTON: return saxton[key];
	}
	return key == PLAYERBOSS_KEYS - 1 ? g_PBossOwnPower : PlayerBossPower_None;
}

/** OnPlayerRunCmdPost: a button that was up in the last command. */
void PlayerBoss_OnButtons(int client, int buttons)
{
	if (g_iPBossUser == 0 || client != g_iPBossClient)
	{
		return;
	}
	int pressed = buttons & ~s_iKeyHeld;
	s_iKeyHeld = buttons;
	if (pressed == 0 || !PlayerBoss_IsOn(client) || !IsPlayerAlive(client))
	{
		return;
	}
	for (int key = 0; key < sizeof(s_iKeyButton); key++)
	{
		PlayerBossPower power = PlayerBossKeys_Power(key);
		if ((pressed & s_iKeyButton[key]) && power != PlayerBossPower_None)
		{
			PlayerBossPower_Use(client, power);
			return;
		}
	}
}

/** TF2's action key, a command of its own. */
bool PlayerBoss_OnKey(int client, KeyValues kv)
{
	char section[64];
	if (!PlayerBoss_IsOn(client) || !IsPlayerAlive(client) || !kv.GetSectionName(section, sizeof(section))
		|| !StrEqual(section, "+use_action_slot_item_server", false))
	{
		return false;
	}
	PlayerBossPower_Use(client, PlayerBossKeys_Power(PLAYERBOSS_KEYS - 1));
	return true;
}

/** Every PLAYERBOSS_TICK: the buttons and what each one waits for. */
void PlayerBossKeys_Show(int client, const char[] name)
{
	if (s_bKeyBody && GetEntProp(client, Prop_Send, "m_nForceTauntCam") == 0)
	{
		PlayerBossKeys_View(client, 1); // another plugin or a taunt switched it off
	}
	char text[240], power[32], wait[16];
	FormatEx(text, sizeof(text), "%.60s\nBoth teams fight you", name);
	if (g_iPBossRow != PLAYERBOSS_LEGEND)
	{
		static const char weapons[][] = { "Axe", "Staff", "Fists" };
		Format(text, sizeof(text), "%s\nLeft click: %s", text, weapons[g_iPBossRow]);
	}
	for (int key = 0; key < PLAYERBOSS_KEYS; key++)
	{
		PlayerBossPower use = PlayerBossKeys_Power(key);
		if (use == PlayerBossPower_None || (g_iPBossRow == PLAYERBOSS_HORSEMANN && key != 0))
		{
			continue; // the Horsemann's action key is the same power again
		}
		int left = PlayerBossPower_Left(use);
		strcopy(wait, sizeof(wait), "ready");
		if (left > 0)
		{
			FormatEx(wait, sizeof(wait), "%d s", left);
		}
		PlayerBossPower_Name(use, power, sizeof(power));
		Format(text, sizeof(text), "%s\n%s%s: %s (%s)", text, s_sKeyName[key], g_iPBossRow == PLAYERBOSS_HORSEMANN ? " or H" : "",
			power, wait);
	}
	SetHudTextParams(0.02, 0.28, 0.6, 255, 160, 60, 255, 0, 0.0, 0.0, 0.0);
	ShowSyncHudText(client, s_hKeyHud, "%s", text);
}

/* -------------------------------- the body -------------------------------- */

/** A whole body animation of the boss's own model. */
void PlayerBoss_Animate(int client, const char[] sequence)
{
	if (s_hKeySequence != null)
	{
		SDKCall(s_hKeySequence, client, sequence);
	}
}

/** An animation of the upper body, while the legs walk on. */
void PlayerBoss_Gesture(int client, int activity)
{
	TE_Start("PlayerAnimEvent");
	TE_WriteNum("m_hPlayer", EntIndexToEntRef(client) & 0x7FFFFFFF);
	TE_WriteNum("m_iEvent", PLAYERBOSS_GESTURE_EVENT);
	TE_WriteNum("m_nData", activity);
	TE_SendToAll();
}

/** TF2_CalcIsAttackCritical: the boss swings the weapon. */
void PlayerBoss_OnSwing(int client)
{
	if (!PlayerBoss_IsOn(client))
	{
		return;
	}
	switch (g_iPBossRow)
	{
		case PLAYERBOSS_HORSEMANN: PlayerHorse_OnSwing(client);
		case PLAYERBOSS_MERASMUS: Merasmus_OnSwing(client);
	}
}

/** The boss hit someone with the axe or the staff. The staff throws them back. */
public void PlayerBoss_OnPlayerHurt(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iPBossUser == 0 || event.GetInt("attacker") != g_iPBossUser || !s_bKeyBody || g_sPBossIcon[0] != '\0'
		|| event.GetInt("custom") == TF_CUSTOM_BURNING)
	{
		return;
	}
	int client = g_iPBossClient, victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim == 0 || victim == client || !PlayerBoss_IsOn(client))
	{
		return;
	}
	EmitGameSoundToAll("Halloween.HeadlessBossAxeHitFlesh", victim);
	if (g_iPBossRow == PLAYERBOSS_MERASMUS && event.GetInt("health") > 0)
	{
		float pos[3];
		GetClientAbsOrigin(client, pos);
		PlayerBoss_Push(pos, victim, 350.0, 250.0);
	}
}

/** The kill icon of the power. The Headtaker has its own already. */
public Action PlayerBoss_OnKill(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iPBossUser == 0 || event.GetInt("attacker") != g_iPBossUser || event.GetInt("userid") == g_iPBossUser)
	{
		return Plugin_Continue;
	}
	char icon[32];
	strcopy(icon, sizeof(icon), g_sPBossIcon);
	if (icon[0] == '\0' && g_iPBossRow == PLAYERBOSS_MERASMUS)
	{
		strcopy(icon, sizeof(icon), event.GetInt("customkill") == TF_CUSTOM_BURNING ? "merasmus_zap" : "merasmus_decap");
	}
	if (icon[0] == '\0')
	{
		return Plugin_Continue;
	}
	event.SetString("weapon", icon);
	event.SetString("weapon_logclassname", icon);
	return Plugin_Changed;
}

/** Only while the Horsemann or Merasmus is there: no voice and no steps of the class under the model. */
public Action PlayerBoss_OnSound(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH],
	int &entity, int &channel, float &volume, int &level, int &pitch, int &flags,
	char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (entity != g_iPBossClient || g_iPBossUser == 0)
	{
		return Plugin_Continue;
	}
	if (StrContains(sample, "footsteps/", false) != -1)
	{
		if (g_iPBossRow == PLAYERBOSS_HORSEMANN)
		{
			PlayerHorse_Step(entity);
		}
		return Plugin_Handled;
	}
	return StrContains(sample, "vo/demoman", false) != -1 || StrContains(sample, "vo/soldier", false) != -1
		? Plugin_Handled : Plugin_Continue;
}
