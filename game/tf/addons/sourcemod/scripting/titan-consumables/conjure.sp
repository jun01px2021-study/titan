// titan-consumables: Spell Caller (titantf/titan#290), Chain Lightning (#270),
// Meteor Shower (#279) and Air Dive (#266). fieldgear.sp calls the gate, the apply
// and the clean-up; all four wait for the server's result and are refunded when
// they cannot be delivered. Chain Lightning and Meteor Shower are in conjure_storm.sp.
//
//   Spell Caller     rolls one spell of s_sConjureName: a rare one in
//                    SPELLCALLER_RARE_PERCENT of 100, else a normal one. The user
//                    casts it with TF2's action key; it casts itself at the end of
//                    SPELLCALLER_SECONDS. Not in MvM (titan-mvm's robot spells use
//                    the same key there).
//   Air Dive         TF2's swimming-in-the-air condition without its overlay, and no
//                    fall damage on the landing after it.
//
// Nothing of them outlives the user's death, the round, the map or the plugin.

#define SPELLCALLER_SECONDS 30.0
#define SPELLCALLER_RARE_PERCENT 20
#define SPELLCALLER_KEY_WAIT 0.15     // the same key picks up a weapon: that goes first
#define SPELLCALLER_RETRY 5.0         // the server was too full for the spell
#define SPELLCALLER_HEAL_RANGE 250.0  // TF2's own range, as are the two times
#define SPELLCALLER_HEAL_SECONDS 3.0
#define SPELLCALLER_UBER_SECONDS 1.0
#define SPELLCALLER_JUMP_SPEED 800.0
#define SPELLCALLER_INVIS_SECONDS 8.0

#define AIRDIVE_SECONDS 15.0

#define CONJURE_NONE -1
#define CONJURE_FIREBALL 0
#define CONJURE_BATS 1
#define CONJURE_HEAL 2
#define CONJURE_JUMP 3
#define CONJURE_INVIS 4
#define CONJURE_ORB 5
#define CONJURE_METEOR 6
#define CONJURE_COUNT 7
#define CONJURE_FIRST_RARE CONJURE_ORB // the spells before it are the normal ones

static const char s_sConjureName[CONJURE_COUNT][] =
{
	"Fireball", "Swarm of Bats", "Healing Aura", "Blast Jump", "Invisibility", "Ball o' Lightning", "Meteor Shower"
};

static const char s_sConjureSound[CONJURE_COUNT][] =
{
	"misc/halloween/spell_fireball_cast.wav", "misc/halloween/spell_bat_cast.wav", "misc/halloween/spell_overheal.wav",
	"misc/halloween/spell_blast_jump.wav", "misc/halloween/spell_stealth.wav", "misc/halloween/spell_lightning_ball_cast.wav",
	"misc/halloween/spell_meteor_cast.wav"
};

static int s_iConjureHeld[MAXPLAYERS + 1] = { CONJURE_NONE, ... };
static float s_flConjureHeldEnd[MAXPLAYERS + 1]; // the held spell casts itself then
static bool s_bConjureKey[MAXPLAYERS + 1];       // the action key went down, the cast waits
static int s_iConjureWeapons[MAXPLAYERS + 1];    // the user's weapons at the key press
static float s_flConjureDiveEnd[MAXPLAYERS + 1]; // 0 = no Air Dive
static Handle s_hConjureTimer; // runs while somebody holds a spell or dives

void Conjure_Precache()
{
	for (int spell = 0; spell < CONJURE_COUNT; spell++)
	{
		PrecacheSound(s_sConjureSound[spell]);
	}
}

bool Conjure_Is(const char[] fn)
{
	return StrEqual(fn, SPELLCALLER_FUNCTION) || StrEqual(fn, CHAINLIGHTNING_FUNCTION)
		|| StrEqual(fn, METEORSHOWER_FUNCTION) || StrEqual(fn, AIRDIVE_FUNCTION);
}

/** Needs entity room when it is used. A Spell Caller looks for room at the cast. */
bool Conjure_Spawns(const char[] fn)
{
	return StrEqual(fn, METEORSHOWER_FUNCTION);
}

/** Refusals before the consume (alive and on a team: Field_CheckUsable): the item is not spent. */
bool Conjure_CheckUsable(int client, const char[] fn)
{
	if (StrEqual(fn, SPELLCALLER_FUNCTION))
	{
		if (s_iConjureHeld[client] != CONJURE_NONE)
		{
			Titan_PrintPlain(client, "\x07FF4040Cast your %s first (action key, H by default). The item was not consumed.", s_sConjureName[s_iConjureHeld[client]]);
			return false;
		}
		return true;
	}
	if (StrEqual(fn, CHAINLIGHTNING_FUNCTION))
	{
		return ChainLightning_CheckUsable(client);
	}
	if (StrEqual(fn, METEORSHOWER_FUNCTION))
	{
		return MeteorShower_CheckUsable(client);
	}
	if (Conjure_IsSwimming(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You are already swimming in the air. The item was not consumed.");
		return false;
	}
	return true;
}

/** The server confirmed the consume. False = refund. */
bool Conjure_Apply(int client, const char[] fn)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2)
	{
		return false;
	}
	if (StrEqual(fn, SPELLCALLER_FUNCTION))
	{
		return SpellCaller_Apply(client);
	}
	if (StrEqual(fn, CHAINLIGHTNING_FUNCTION))
	{
		return ChainLightning_Apply(client);
	}
	if (StrEqual(fn, METEORSHOWER_FUNCTION))
	{
		return MeteorShower_Apply(client);
	}
	return AirDive_Apply(client);
}

/**
 * Nothing of these items stays on this player: death, disconnect, the end or
 * start of a round and the unload. `lives` = they play on, so an Air Dive in
 * mid-air still ends without fall damage and a lost spell is told.
 */
void Conjure_End(int client, bool lives)
{
	if (lives && s_iConjureHeld[client] != CONJURE_NONE && IsClientInGame(client))
	{
		Titan_PrintPlain(client, "Your %s spell is gone.", s_sConjureName[s_iConjureHeld[client]]);
	}
	s_iConjureHeld[client] = CONJURE_NONE;
	s_bConjureKey[client] = false;
	MeteorShower_End(client);
	AirDive_End(client, lives);
}

/** Map end: the entities go with the map and TIMER_FLAG_NO_MAPCHANGE closes the timer. */
void Conjure_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iConjureHeld[client] = CONJURE_NONE;
		s_bConjureKey[client] = false;
		s_flConjureDiveEnd[client] = 0.0;
	}
	s_hConjureTimer = null;
	ConjureStorm_OnMapEnd();
}

static void Conjure_StartTimer()
{
	if (s_hConjureTimer == null)
	{
		s_hConjureTimer = CreateTimer(0.2, Timer_ConjureTick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** Held spells cast themselves and dives end at their time; stops when nobody has either. */
public Action Timer_ConjureTick(Handle timer)
{
	float now = GetGameTime();
	bool busy = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_iConjureHeld[client] == CONJURE_NONE && s_flConjureDiveEnd[client] == 0.0)
		{
			continue;
		}
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) < 2)
		{
			Conjure_End(client, false);
			continue;
		}
		if (s_flConjureDiveEnd[client] != 0.0
			&& (now >= s_flConjureDiveEnd[client] || !TF2_IsPlayerInCondition(client, TFCond_SwimmingNoEffects)))
		{
			AirDive_End(client, true);
		}
		if (s_iConjureHeld[client] != CONJURE_NONE && now >= s_flConjureHeldEnd[client])
		{
			SpellCaller_Cast(client);
		}
		busy = busy || s_iConjureHeld[client] != CONJURE_NONE || s_flConjureDiveEnd[client] != 0.0;
	}
	if (busy)
	{
		return Plugin_Continue;
	}
	s_hConjureTimer = null;
	return Plugin_Stop;
}

/* ------------------------------- Spell Caller ------------------------------ */

static bool SpellCaller_Apply(int client)
{
	if (s_iConjureHeld[client] != CONJURE_NONE)
	{
		return false;
	}
	bool rare = GetRandomInt(1, 100) <= SPELLCALLER_RARE_PERCENT;
	int spell = rare ? GetRandomInt(CONJURE_FIRST_RARE, CONJURE_COUNT - 1) : GetRandomInt(0, CONJURE_FIRST_RARE - 1);
	s_iConjureHeld[client] = spell;
	s_flConjureHeldEnd[client] = GetGameTime() + SPELLCALLER_SECONDS;
	s_bConjureKey[client] = false;
	Conjure_StartTimer();
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07008EC1Spell Caller\x01 and holds %s: \x07008EC1%s\x01!", name, rare ? "a rare spell" : "a spell", s_sConjureName[spell]);
	Titan_PrintPlain(client, "Press your action key (H by default) to cast it. It casts itself where you look after %d seconds, and is lost if you die.", RoundToFloor(SPELLCALLER_SECONDS));
	Titan_PrintHint(client, "%s: press your action key (H) to cast it", s_sConjureName[spell]);
	LogMessage("Spell Caller: %L rolled %s", client, s_sConjureName[spell]);
	return true;
}

/** A client command: true when it is the action key and the user holds a spell, so TF2 does not get it. */
bool Conjure_OnKey(int client, KeyValues kv)
{
	char section[64];
	if (!Cons_IsHuman(client) || s_iConjureHeld[client] == CONJURE_NONE || !IsPlayerAlive(client)
		|| !kv.GetSectionName(section, sizeof(section)) || !StrEqual(section, "+use_action_slot_item_server", false))
	{
		return false;
	}
	if (!s_bConjureKey[client])
	{
		s_bConjureKey[client] = true;
		s_iConjureWeapons[client] = SpellCaller_Weapons(client);
		CreateTimer(SPELLCALLER_KEY_WAIT, Timer_ConjureKey, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	}
	return true;
}

/** A number that changes when the player gets another weapon in one of the first three slots. */
static int SpellCaller_Weapons(int client)
{
	int sum = 0;
	for (int slot = 0; slot < 3; slot++)
	{
		sum = sum * 4099 + GetPlayerWeaponSlot(client, slot);
	}
	return sum;
}

public Action Timer_ConjureKey(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !s_bConjureKey[client])
	{
		return Plugin_Stop;
	}
	s_bConjureKey[client] = false;
	if (s_iConjureHeld[client] != CONJURE_NONE && IsPlayerAlive(client) && SpellCaller_Weapons(client) == s_iConjureWeapons[client])
	{
		SpellCaller_Cast(client);
	}
	return Plugin_Stop; // other weapons: the key picked one up, the spell stays
}

static void SpellCaller_Cast(int client)
{
	int spell = s_iConjureHeld[client];
	bool done = true;
	switch (spell)
	{
		case CONJURE_FIREBALL: done = SpellCaller_Throw(client, "tf_projectile_spellfireball", TITAN_SPELL_SPEED);
		case CONJURE_BATS: done = SpellCaller_Throw(client, "tf_projectile_spellbats", TITAN_SPELL_SPEED);
		case CONJURE_ORB: done = SpellCaller_Throw(client, "tf_projectile_lightningorb", TITAN_SPELL_ORB_SPEED);
		case CONJURE_METEOR: done = SpellCaller_Throw(client, "tf_projectile_spellmeteorshower", TITAN_SPELL_SPEED);
		case CONJURE_HEAL: SpellCaller_Heal(client);
		case CONJURE_JUMP: SpellCaller_Jump(client);
		case CONJURE_INVIS: TF2_AddCondition(client, TFCond_StealthedUserBuffFade, SPELLCALLER_INVIS_SECONDS, client);
	}
	if (!done)
	{
		float again = GetGameTime() + SPELLCALLER_RETRY;
		if (s_flConjureHeldEnd[client] < again)
		{
			s_flConjureHeldEnd[client] = again;
		}
		Titan_PrintPlain(client, "\x07FF4040The server is too full for a spell right now. You keep it, try again in a moment.");
		return;
	}
	s_iConjureHeld[client] = CONJURE_NONE;
	EmitSoundToAll(s_sConjureSound[spell], client);
}

static bool SpellCaller_Throw(int client, const char[] classname, float speed)
{
	return Cons_HasRoom() && Titan_ThrowSpell(client, classname, speed);
}

/** The user and living team mates near them: a moment of invulnerability and a quick heal, as TF2's spell. */
static void SpellCaller_Heal(int client)
{
	float from[3], at[3];
	int team = GetClientTeam(client);
	GetClientAbsOrigin(client, from);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Cons_IsValid(i) || !IsPlayerAlive(i) || GetClientTeam(i) != team)
		{
			continue;
		}
		GetClientAbsOrigin(i, at);
		if (GetVectorDistance(from, at) <= SPELLCALLER_HEAL_RANGE)
		{
			TF2_AddCondition(i, TFCond_UberchargedCanteen, SPELLCALLER_UBER_SECONDS, client);
			TF2_AddCondition(i, TFCond_HalloweenQuickHeal, SPELLCALLER_HEAL_SECONDS, client);
		}
	}
}

/** Straight up, keeping the user's own speed, with no fall damage on the landing. */
static void SpellCaller_Jump(int client)
{
	float velocity[3];
	GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
	velocity[2] = (velocity[2] > 0.0 ? velocity[2] : 0.0) + SPELLCALLER_JUMP_SPEED;
	SetEntPropEnt(client, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
	Pad_NoFallDamage(client);
}

/* --------------------------------- Air Dive -------------------------------- */

static bool Conjure_IsSwimming(int client)
{
	return s_flConjureDiveEnd[client] != 0.0 || TF2_IsPlayerInCondition(client, TFCond_SwimmingNoEffects)
		|| TF2_IsPlayerInCondition(client, TFCond_SwimmingCurse);
}

static bool AirDive_Apply(int client)
{
	if (Conjure_IsSwimming(client))
	{
		return false;
	}
	TF2_AddCondition(client, TFCond_SwimmingNoEffects, AIRDIVE_SECONDS + 1.0, client); // the tick ends it; a second more for a lost tick
	if (!TF2_IsPlayerInCondition(client, TFCond_SwimmingNoEffects))
	{
		return false;
	}
	s_flConjureDiveEnd[client] = GetGameTime() + AIRDIVE_SECONDS;
	Conjure_StartTimer();
	EmitSoundToAll(s_sConjureSound[CONJURE_JUMP], client);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s took an \x0700AA4CAir Dive\x01: they swim through the air for %d seconds!", name, RoundToFloor(AIRDIVE_SECONDS));
	Titan_PrintHint(client, "Hold jump to rise, or look where you want to swim");
	LogMessage("Air Dive: %L swims in the air for %.0f seconds", client, AIRDIVE_SECONDS);
	return true;
}

/** Back to walking. `lives`: the fall that follows does not hurt. */
static void AirDive_End(int client, bool lives)
{
	if (s_flConjureDiveEnd[client] == 0.0)
	{
		return;
	}
	s_flConjureDiveEnd[client] = 0.0;
	if (!IsClientInGame(client))
	{
		return;
	}
	if (TF2_IsPlayerInCondition(client, TFCond_SwimmingNoEffects))
	{
		TF2_RemoveCondition(client, TFCond_SwimmingNoEffects);
	}
	if (lives && IsPlayerAlive(client))
	{
		Pad_NoFallDamage(client);
		Titan_PrintPlain(client, "Your \x0700AA4CAir Dive\x01 is over.");
	}
}
