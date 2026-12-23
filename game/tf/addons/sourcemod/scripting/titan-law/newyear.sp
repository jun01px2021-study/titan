// `newyear_show` (#1684): one point for everyone who is on the server when one
// of the 27 New Year midnights passes (titan-seasonal). Playing, in spectator,
// AFK or while the server plays for them: being here is the whole task.
//
// A map change or a slow join must not cost it, so a player who comes in up to
// four minutes after midnight counts too. It is sent once their campaign
// contract is loaded and has been for two looks in a row (titan-challenges reads
// the same snapshot), at most ten minutes after midnight; the API takes it for
// fifteen (apps/server, services/challenges/newyear-show.ts). Players belong to
// the userid in the slot, which stays the same over a map change.

#define NYLAW_EVERY 5.0

static int s_iNYLawAt;                      // the midnight below
static int s_iNYLawOwner[MAXPLAYERS + 1];   // userid seen in the slot, below 0 once it was sent
static int s_iNYLawLooks[MAXPLAYERS + 1];
static int s_iNYLawSeen;
static int s_iNYLawSent;

void NewYearLaw_Init()
{
	CreateTimer(NYLAW_EVERY, Timer_NewYearLaw, _, TIMER_REPEAT);
}

/** The unix time of a midnight that has just passed, 0 for none or without titan-seasonal. */
static int NewYearLaw_Midnight()
{
	if (GetFeatureStatus(FeatureType_Native, "TitanSeasonal_NewYearPassed") != FeatureStatus_Available)
	{
		return 0;
	}
	return TitanSeasonal_NewYearPassed(NYLAW_SEND);
}

static void NewYearLaw_Begin(int at)
{
	s_iNYLawAt = at;
	s_iNYLawSeen = 0;
	s_iNYLawSent = 0;
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_iNYLawOwner[client] = 0;
		s_iNYLawLooks[client] = 0;
	}
}

public Action Timer_NewYearLaw(Handle timer)
{
	int at = NewYearLaw_Midnight();
	if (at != s_iNYLawAt)
	{
		if (s_iNYLawAt != 0)
		{
			LogMessage("titan-law: New Year show %d: %d players here, sent for %d with the contract", s_iNYLawAt, s_iNYLawSeen, s_iNYLawSent);
		}
		NewYearLaw_Begin(at);
	}
	if (at == 0)
	{
		return Plugin_Continue;
	}
	int since = GetTime() - at;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			continue;
		}
		int userid = GetClientUserId(client);
		int before = s_iNYLawOwner[client];
		if (before == -userid)
		{
			continue; // sent
		}
		bool send = NewYearLaw_Step(userid, since, Titan_HasCampaignModule(client, LAW_NEWYEAR_SHOW), s_iNYLawOwner[client], s_iNYLawLooks[client]);
		if (before != userid && s_iNYLawOwner[client] != before)
		{
			s_iNYLawSeen++;
		}
		if (send && Law_Fire(client, 0, LAW_NEWYEAR_SHOW))
		{
			s_iNYLawSent++;
		}
	}
	return Plugin_Continue;
}
