// titan-consumables: the Saxton Hale Egg (titantf/titan#288), called by summon.sp.
// Saxton Hale is a guest bot of titan-legends (TitanLegends_AddGuest, the way
// titan-mvm's visiting robots come): it joins, appears near an objective, hunts
// both teams, stays out of the objective and leaves at the round end. This file
// makes him what he is: a Heavy in TF2's own Saxton Hale mask with only his
// fists, fast, hard to push, with the health of the Horsemann Egg and the damage
// cap and rewards of every boss egg (World_OnBossDamage). TF2 ships no Saxton
// Hale player model: Valve's is packed into the vsh_ maps.
// In MvM he takes the place of a robot of the wave instead: saxton_mvm.sp.
//
// One at a time, then a cooldown. Refunded when he never comes or is gone in his
// first SAXTON_SETTLE seconds without a player having beaten him.

#define SAXTON_TAG 1000 // ends in 0, which titan-mvm reads as "none of my robots" (Charge_ValidTier)
#define SAXTON_BASEHEALTH 3000
#define SAXTON_HEALTH_PER_PLAYER 200
#define SAXTON_HEAVY_HEALTH 300
#define SAXTON_SPEED 1.4        // a Heavy walks at 230, so 322: a Medic's speed
#define SAXTON_DAMAGE 2.0
#define SAXTON_PUSH 0.4         // of the usual knockback and airblast
#define SAXTON_LIFETIME 180.0
#define SAXTON_COOLDOWN 300     // seconds between two on one server
#define SAXTON_COME 45.0        // titan-legends gives up after 40 seconds and does not tell us
#define SAXTON_SETTLE 25.0
#define SAXTON_MASK 277         // items_game: "Halloween Mask - Saxton Hale"
#define SAXTON_MASK_MODEL "models/player/items/all_class/halloween_bag_saxton_heavy.mdl"
#define SAXTON_NAME "Saxton Hale"

static bool s_bSaxtonOn;     // asked for or here
static int s_iSaxton;        // userid of his bot, 0 until he is here
static int s_iSaxtonUser;    // userid of the summoner
static char s_sSaxtonEvent[SPECTACLE_EVENT_LEN]; // the consume to refund
static int s_iSaxtonAt;      // GetTime() of the last use (0 = never)
static float s_flSaxtonAsked;
static float s_flSaxtonCame;
static int s_iSaxtonMask = INVALID_ENT_REFERENCE;
static Handle s_hSaxtonTimer;
static Handle s_hSaxtonEquip; // CTFPlayer::EquipWearable

void Saxton_Init()
{
	HookEvent("player_death", Saxton_OnDeath);
	SaxtonMvm_Init();
	GameData conf = new GameData("tf2.titan");
	if (conf == null)
	{
		return; // he comes without his mask
	}
	StartPrepSDKCall(SDKCall_Player);
	if (PrepSDKCall_SetFromConf(conf, SDKConf_Virtual, "CTFPlayer::EquipWearable"))
	{
		PrepSDKCall_AddParameter(SDKType_CBaseEntity, SDKPass_Pointer);
		s_hSaxtonEquip = EndPrepSDKCall();
	}
	delete conf;
}

void Saxton_Precache()
{
	PrecacheModel(SAXTON_MASK_MODEL, true);
}

/** Refusals before the consume: the egg is not spent. */
bool Saxton_CheckUsable(int client)
{
	if (!Saxton_IsReady())
	{
		Titan_PrintPlain(client, "\x07FF4040Saxton Hale is not available on this server right now. The item was not consumed.");
		return false;
	}
	if (s_bSaxtonOn)
	{
		Titan_PrintPlain(client, "\x07FF4040Saxton Hale is already here or on his way. The item was not consumed.");
		return false;
	}
	if (Spectacle_WaitLeft(s_iSaxtonAt, SAXTON_COOLDOWN) > 0)
	{
		Cons_PrintCooldown(client, "Saxton Hale Egg", Spectacle_WaitLeft(s_iSaxtonAt, SAXTON_COOLDOWN));
		return false;
	}
	return SaxtonMvm_Here() ? SaxtonMvm_CheckUsable(client) : Summon_HasRoom(client, 1);
}

static bool Saxton_IsReady()
{
	return g_bAttrib && (SaxtonMvm_Here() || (Summon_HasNative("TitanLegends_CanAddGuest") && Summon_HasNative("TitanLegends_AddGuest")
		&& Summon_HasNative("TitanLegends_RemoveGuest")));
}

/** Confirmed consume: his bot is asked for. False = refund. */
bool Saxton_Start(int client, const char[] eventId)
{
	char reason[96];
	bool mvm = SaxtonMvm_Here();
	if (s_bSaxtonOn || !Saxton_IsReady() || Spectacle_WaitLeft(s_iSaxtonAt, SAXTON_COOLDOWN) > 0
		|| (!mvm && Summon_FreeSlots() < 1 + SUMMON_FREE_SLOTS))
	{
		return false; // someone else was faster, or the server filled up
	}
	int robot = mvm ? SaxtonMvm_Pick(client) : 0;
	if (mvm && robot == 0)
	{
		LogMessage("Saxton Hale Egg: %L refunded (no robot he can take the place of)", client);
		return false;
	}
	if (!mvm && !TitanLegends_AddGuest(view_as<int>(TFClass_Heavy), SAXTON_TAG, reason, sizeof(reason)))
	{
		LogMessage("Saxton Hale Egg: %L refunded (%s)", client, reason);
		return false;
	}
	s_bSaxtonOn = true;
	s_iSaxton = 0;
	s_iSaxtonUser = GetClientUserId(client);
	strcopy(s_sSaxtonEvent, sizeof(s_sSaxtonEvent), eventId);
	s_iSaxtonAt = GetTime();
	s_flSaxtonAsked = GetEngineTime();
	s_flSaxtonCame = 0.0;
	s_hSaxtonTimer = CreateTimer(1.0, Timer_Saxton, _, TIMER_REPEAT);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s hatched a \x07FF8000Saxton Hale Egg\x01: Saxton Hale is on his way!", name);
	LogMessage("Saxton Hale Egg: %L called Saxton Hale", client);
	if (mvm)
	{
		SaxtonMvm_Take(robot);
		Saxton_Become(robot);
	}
	return true;
}

/** titan-legends: the bot stands near an objective as a plain robot Heavy. */
public void TitanLegends_OnGuestSpawned(int client, int tag)
{
	if (tag != SAXTON_TAG)
	{
		return;
	}
	if (!s_bSaxtonOn || s_iSaxton != 0 || !g_bAttrib)
	{
		TitanLegends_RemoveGuest(client, "nobody waits for Saxton Hale any more");
		return;
	}
	Saxton_Become(client);
}

/** The Heavy `client`, a guest bot or a robot of the wave, is Saxton Hale from now on. */
static void Saxton_Become(int client)
{
	s_iSaxton = GetClientUserId(client);
	s_flSaxtonCame = GetEngineTime();
	int health = SAXTON_BASEHEALTH + Titan_CountPlayers() * SAXTON_HEALTH_PER_PLAYER;
	health += RoundFloat(float(health) * World_HealthMultiplierBonus());

	SetVariantString(""); // the human Heavy instead of the robot
	AcceptEntityInput(client, "SetCustomModel");
	s_iSaxtonMask = INVALID_ENT_REFERENCE;
	Saxton_Strip(client);
	s_iSaxtonMask = Saxton_NewMask(client);
	TF2Attrib_SetByDefIndex(client, 26, float(health - SAXTON_HEAVY_HEALTH));
	TF2Attrib_SetByDefIndex(client, 107, SAXTON_SPEED);
	TF2Attrib_SetByDefIndex(client, 2, SAXTON_DAMAGE);
	TF2Attrib_SetByDefIndex(client, 252, SAXTON_PUSH);
	TF2Attrib_SetByDefIndex(client, 329, SAXTON_PUSH);
	TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01); // TF2 works out the move speed again
	SetEntityHealth(client, health);
	SDKHook(client, SDKHook_OnTakeDamageAlive, World_OnBossDamage);
	SetClientName(client, SAXTON_NAME);

	float pos[3];
	GetClientAbsOrigin(client, pos);
	Cons_Particle(pos, "halloween_boss_summon", 5.0);
	EmitGameSoundToAll("Halloween.HeadlessBossSpawnRumble"); // precached by horsemann.sp
	Titan_PrintPlainAll("\x07FF8000Saxton Hale\x01 is here with %d health! %s", health,
		SaxtonMvm_Is(client) ? "He fights for the robots." : "Both teams can fight him.");
	PrintCenterTextAll("Saxton Hale is here!");
	LogMessage("Saxton Hale Egg: he came at %.0f %.0f %.0f with %d health", pos[0], pos[1], pos[2], health);
}

/** Only his fists and his mask stay: a loadout plugin can dress a bot after it spawned. */
static void Saxton_Strip(int client)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client && EntIndexToEntRef(entity) != s_iSaxtonMask)
		{
			RemoveEntity(entity);
		}
	}
	if (GetPlayerWeaponSlot(client, 0) != -1 || GetPlayerWeaponSlot(client, 1) != -1)
	{
		TF2_RemoveWeaponSlot(client, 0);
		TF2_RemoveWeaponSlot(client, 1);
		Titan_SwitchToSlot(client, 2);
	}
}

/** TF2 uses a robot of the wave again, a guest bot leaves with its mask. */
static void Saxton_RemoveMask()
{
	int mask = EntRefToEntIndex(s_iSaxtonMask);
	s_iSaxtonMask = INVALID_ENT_REFERENCE;
	if (mask > MaxClients)
	{
		RemoveEntity(mask);
	}
}

/** The mask on a Heavy's head, as an entity reference (INVALID_ENT_REFERENCE = none). Looks only: also for playerboss_body.sp. */
int Saxton_NewMask(int client)
{
	if (s_hSaxtonEquip == null || !Cons_HasRoom())
	{
		return INVALID_ENT_REFERENCE;
	}
	int mask = CreateEntityByName("tf_wearable");
	if (mask <= MaxClients)
	{
		return INVALID_ENT_REFERENCE;
	}
	SetEntData(mask, FindSendPropInfo("CTFWearable", "m_iItemDefinitionIndex"), SAXTON_MASK);
	SetEntData(mask, FindSendPropInfo("CTFWearable", "m_bInitialized"), 1);
	SetEntData(mask, FindSendPropInfo("CTFWearable", "m_iEntityLevel"), 10);
	SetEntData(mask, FindSendPropInfo("CTFWearable", "m_iEntityQuality"), 6);
	SetEntProp(mask, Prop_Send, "m_bValidatedAttachedEntity", 1);
	DispatchSpawn(mask);
	SDKCall(s_hSaxtonEquip, client, mask);
	return EntIndexToEntRef(mask);
}

public Action Timer_Saxton(Handle timer)
{
	float now = GetEngineTime();
	int boss = GetClientOfUserId(s_iSaxton);
	if (s_flSaxtonCame == 0.0)
	{
		if (now - s_flSaxtonAsked < SAXTON_COME)
		{
			return Plugin_Continue;
		}
		s_hSaxtonTimer = null; // this timer ends now; Saxton_End must not delete it
		Saxton_End("he could not join the server");
		return Plugin_Stop;
	}
	if (SaxtonMvm_Is(boss) && IsClientInGame(boss) && !SaxtonMvm_Still(boss))
	{
		s_iSaxton = 0;
		s_hSaxtonTimer = null;
		Saxton_RemoveMask();
		Saxton_End("the wave took its robot back");
		return Plugin_Stop;
	}
	if (now - s_flSaxtonCame < SAXTON_LIFETIME)
	{
		if (boss != 0 && IsClientInGame(boss) && IsPlayerAlive(boss))
		{
			Saxton_Strip(boss);
		}
		return Plugin_Continue;
	}
	if (boss != 0 && IsClientInGame(boss))
	{
		float pos[3];
		GetClientAbsOrigin(boss, pos);
		Cons_Particle(pos, "ghost_appearation", 3.0);
	}
	Titan_PrintPlainAll("\x07FF8000Saxton Hale\x01 has better things to do and left.");
	s_hSaxtonTimer = null;
	Saxton_End("his time was up");
	return Plugin_Stop;
}

public void Saxton_OnDeath(Event event, const char[] eventName, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	if (s_iSaxton == 0 || userid != s_iSaxton)
	{
		return;
	}
	s_iSaxton = 0; // titan-legends sends the dead bot away
	int boss = GetClientOfUserId(userid);
	if (SaxtonMvm_Is(boss))
	{
		SaxtonMvm_Release(boss, false);
		Saxton_RemoveMask();
	}
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (attacker == 0 || attacker == boss)
	{
		Titan_PrintPlainAll("\x07FF8000Saxton Hale\x01 is gone.");
		Saxton_End("the map killed him");
		return;
	}
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(attacker, name, sizeof(name));
	Titan_PrintPlainAll("%s defeated \x07FF8000Saxton Hale\x01!", name);
	Saxton_End("he was defeated", true);
}

/** He goes, or is no longer waited for. Refunded when he never got to fight. */
void Saxton_End(const char[] why, bool beaten = false)
{
	if (!s_bSaxtonOn)
	{
		return;
	}
	s_bSaxtonOn = false;
	delete s_hSaxtonTimer;
	int boss = GetClientOfUserId(s_iSaxton);
	s_iSaxton = 0;
	if (SaxtonMvm_Is(boss))
	{
		SaxtonMvm_Release(boss, true);
		Saxton_RemoveMask();
	}
	else if (boss != 0 && Summon_HasNative("TitanLegends_RemoveGuest"))
	{
		TitanLegends_RemoveGuest(boss, why);
	}
	if (beaten || (s_flSaxtonCame != 0.0 && GetEngineTime() - s_flSaxtonCame >= SAXTON_SETTLE))
	{
		LogMessage("Saxton Hale Egg: he left (%s)", why);
		return;
	}
	s_iSaxtonAt = 0; // no cooldown for a fight that did not happen
	Summon_Refund(s_iSaxtonUser, s_sSaxtonEvent, SAXTON_FUNCTION, "Saxton Hale Egg", why);
}

/** His bot leaves alive: sent away by titan-legends (a Legend comes) or kicked. */
void Saxton_ResetClient(int client)
{
	if (s_iSaxton != 0 && GetClientOfUserId(s_iSaxton) == client)
	{
		s_iSaxton = 0;
		SaxtonMvm_Forget();
		Saxton_End("he had to leave the server");
	}
}
