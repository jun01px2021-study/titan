// titan-legends: helpers of the neutral legends' bots (neutral.sp, #1080):
// which legends out are neutral, and the bot quota held while their bots are in.
// Included before neutral.sp.

/* Bot quota as it was before the first legend bot came. */
static bool s_bNeutralQuotaSaved;
static int s_iNeutralQuota;
static char s_sNeutralQuotaMode[16];
/** Another plugin holds the quota for bots of its own (TitanLegends_HoldBotQuota). */
static bool s_bNeutralQuotaLent;

/** A neutral legend, a guest robot (guest.sp) or a player boss (neutral-player.sp) is out on this server now. */
bool Neutral_IsActive()
{
	for (int slot = 0; slot < MAX_LEGENDS_ACTIVE; slot++)
	{
		if (g_iBoss[slot] != 0 && g_bBossNeutral[slot])
		{
			return true;
		}
	}
	return Guest_AnyOut() || NeutralPlayer_Client() != 0;
}

/** `client` is a neutral legend, a guest robot or a player boss now. */
bool Neutral_IsNeutral(int client)
{
	int slot = Legends_SlotOf(client);
	return (slot != -1 && g_bBossNeutral[slot]) || Guest_IsOut(client) || NeutralPlayer_Is(client);
}

/** A fill or match quota would kick the extra bot: hold the bots as they are while legend bots are in. */
void Neutral_HoldQuota()
{
	ConVar quota = FindConVar("tf_bot_quota");
	ConVar quotaMode = FindConVar("tf_bot_quota_mode");
	if (quota == null || quotaMode == null || s_bNeutralQuotaSaved)
	{
		return;
	}
	s_bNeutralQuotaSaved = true;
	s_iNeutralQuota = quota.IntValue;
	quotaMode.GetString(s_sNeutralQuotaMode, sizeof(s_sNeutralQuotaMode));
	if (!StrEqual(s_sNeutralQuotaMode, "normal", false))
	{
		quotaMode.SetString("normal");
		quota.IntValue = Neutral_CountBots();
	}
}

/** A legend bot joined: pin the bot count with it in, so the quota manager keeps it. */
void Neutral_PinQuota()
{
	ConVar quota = FindConVar("tf_bot_quota");
	if (quota != null)
	{
		quota.IntValue = Neutral_CountBots();
	}
}

bool Neutral_QuotaIsLent()
{
	return s_bNeutralQuotaLent;
}

/** native bool TitanLegends_CanAddGuest(char[] reason, int maxlen); */
public any Native_CanAddGuest(Handle plugin, int numParams)
{
	char reason[96];
	bool can = Guest_CanStart(reason, sizeof(reason));
	SetNativeString(1, reason, GetNativeCell(2));
	return can;
}

/** native bool TitanLegends_HoldBotQuota(bool hold); */
public any Native_HoldBotQuota(Handle plugin, int numParams)
{
	bool hold = GetNativeCell(1);
	if (hold && !g_bRobotServer)
	{
		s_bNeutralQuotaLent = true;
		Neutral_HoldQuota();
		Neutral_PinQuota();
	}
	else if (!hold && s_bNeutralQuotaLent)
	{
		s_bNeutralQuotaLent = false;
		Neutral_RestoreQuotaIfDone();
	}
	return s_bNeutralQuotaLent;
}

/** A guest bot left while others stay: pin the count again, so the quota calls no new bot for it. */
void Neutral_RepinQuota()
{
	if (s_bNeutralQuotaSaved)
	{
		Neutral_PinQuota();
	}
}

/** No legend bot is left or coming: the quota goes back to what it was. */
void Neutral_RestoreQuota()
{
	if (!s_bNeutralQuotaSaved)
	{
		return;
	}
	s_bNeutralQuotaSaved = false;
	s_bNeutralQuotaLent = false;
	ConVar quotaMode = FindConVar("tf_bot_quota_mode");
	if (quotaMode != null)
	{
		quotaMode.SetString(s_sNeutralQuotaMode);
	}
	ConVar quota = FindConVar("tf_bot_quota");
	if (quota != null)
	{
		quota.IntValue = s_iNeutralQuota;
	}
}
