// titan-admin: Titan+ expiry reminder (legacy role.sp Event_RoundEnd →
// `SELECT expire FROM role`). At round end every player with the Titan+ flag
// (custom4) is told when the subscription ends, from the foundation
// `profile.plus` section (expiresAt null = lifetime).

void Plus_Init()
{
	HookEvent("mvm_wave_complete", Plus_OnRoundEnd, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_win", Plus_OnRoundEnd, EventHookMode_PostNoCopy);
	HookEvent("mvm_mission_complete", Plus_OnRoundEnd, EventHookMode_PostNoCopy);
}

public void Plus_OnRoundEnd(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_bApi)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Admin_IsHuman(client) && CheckCommandAccess(client, "custom4_admin", ADMFLAG_CUSTOM4) && TitanAPI_IsPlayerLoaded(client))
		{
			Plus_Remind(client);
		}
	}
}

static void Plus_Remind(int client)
{
	bool active;
	if (!TitanAPI_GetBool(client, "profile.plus.active", active))
	{
		return;
	}
	int expiresAt;
	bool hasExpiry = TitanAPI_GetInt(client, "profile.plus.expiresAt", expiresAt) && expiresAt > 0;
	char date[48], zone[16];
	if (hasExpiry)
	{
		int offset = Titan_PlayerZone(client, zone, sizeof(zone));
		Titan_FormatZoneDateTime(expiresAt, offset, zone, date, sizeof(date));
	}
	if (active && !hasExpiry)
	{
		PrintToChat(client, "%sYour Titan Plus subscription is granted for \x0764E765lifetime\x07FFFFFF.", TITAN_CHAT_TAG);
	}
	else if (active)
	{
		PrintToChat(client, "%sYour Titan Plus subscription will end on \x074BDEFF%s\x07FFFFFF.", TITAN_CHAT_TAG, date);
	}
	else if (hasExpiry)
	{
		PrintToChat(client, "%sYour Titan Plus subscription expired on \x07CF7336%s\x07FFFFFF. Consider renewing to enjoy the great benefits!", TITAN_CHAT_TAG, date);
	}
}
