// titan-consumables: the sentry gun of the Call of Sentry (titantf/titan#268).
// nextdeath.sp arms and consumes the item; this is what stands where the user
// fell: a level 2 sentry of their team for NEXT_SENTRY_SECONDS, one per player.

#define NEXT_SENTRY_SECONDS 60.0
#define NEXT_SENTRY_SOUND "weapons/sentry_finish.wav"

static int s_iSentryRef[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int s_iSentryUser[MAXPLAYERS + 1];
static int s_iSentryTeam[MAXPLAYERS + 1];
static float s_flSentryEnd[MAXPLAYERS + 1];
static Handle s_hSentryTimer[MAXPLAYERS + 1];

void NextDeath_PrecacheSentry()
{
	PrecacheSound(NEXT_SENTRY_SOUND);
}

/** The sentry gun `client` called is still up. */
bool NextDeath_SentryStands(int client)
{
	return EntRefToEntIndex(s_iSentryRef[client]) > MaxClients;
}

/** The map takes the sentry and its timer with it. */
void NextDeath_ForgetSentry(int client)
{
	s_iSentryRef[client] = INVALID_ENT_REFERENCE;
	s_iSentryUser[client] = 0;
	s_hSentryTimer[client] = null;
}

/** The server confirmed the consume (NextDeath_Apply). False = refund. */
bool NextDeath_BuildSentry(int client, const float fell[3], float yaw, int team)
{
	float mins[3], maxs[3], spot[3];
	NextDeath_Hull(NEXT_SENTRY, mins, maxs);
	if (NextDeath_SentryStands(client) || !Cons_CanSpawnEntity()
		|| !NextDeath_FindSpot(fell, mins, maxs, 0, NEXT_SENTRY, spot))
	{
		return false;
	}
	int sentry = CreateEntityByName("obj_sentrygun");
	if (sentry <= MaxClients)
	{
		return false;
	}
	char value[8];
	IntToString(team, value, sizeof(value));
	float angles[3];
	angles[1] = yaw;
	DispatchKeyValueVector(sentry, "origin", spot);
	DispatchKeyValueVector(sentry, "angles", angles);
	DispatchKeyValue(sentry, "TeamNum", value);
	DispatchKeyValue(sentry, "defaultupgrade", "1"); // level 2, with its normal, limited ammo
	if (!DispatchSpawn(sentry))
	{
		RemoveEntity(sentry);
		return false;
	}
	SetVariantInt(team);
	AcceptEntityInput(sentry, "SetTeam");
	ActivateEntity(sentry);
	SetEntProp(sentry, Prop_Send, "m_iHighestUpgradeLevel", 2);
	SetEntProp(sentry, Prop_Send, "m_nSkin", team - 2);
	SetEntPropEnt(sentry, Prop_Send, "m_hBuilder", client); // its kills are the user's

	s_iSentryRef[client] = EntIndexToEntRef(sentry);
	s_iSentryUser[client] = GetClientUserId(client);
	s_iSentryTeam[client] = team;
	s_flSentryEnd[client] = GetGameTime() + NEXT_SENTRY_SECONDS;
	delete s_hSentryTimer[client];
	s_hSentryTimer[client] = CreateTimer(1.0, Timer_NextDeathSentry, client, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	EmitSoundToAll(NEXT_SENTRY_SOUND, sentry);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s fell, but their \x07008EC1Call of Sentry\x01 was heard: a sentry gun stands there for %d seconds!", name, RoundToFloor(NEXT_SENTRY_SECONDS));
	LogMessage("Call of Sentry: %L got a level 2 sentry for %.0f seconds", client, NEXT_SENTRY_SECONDS);
	return true;
}

/** Ends with its time, its destruction, or an owner who left or changed team. */
public Action Timer_NextDeathSentry(Handle timer, int client)
{
	if (GetGameTime() < s_flSentryEnd[client] && NextDeath_SentryStands(client)
		&& Field_IsSame(client, s_iSentryUser[client], s_iSentryTeam[client]))
	{
		return Plugin_Continue;
	}
	s_hSentryTimer[client] = null; // this timer ends now; NextDeath_RemoveSentry must not delete it
	NextDeath_RemoveSentry(client);
	return Plugin_Stop;
}

void NextDeath_RemoveSentry(int client)
{
	s_iSentryUser[client] = 0;
	delete s_hSentryTimer[client];
	Field_Kill(s_iSentryRef[client]);
}
