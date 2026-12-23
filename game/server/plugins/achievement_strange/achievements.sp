// Instant Achievement + Strange Farming: sm_giveall and sm_giveitems.

// ===========================================================================
// Achievements
// ===========================================================================

// True when this client may run a command now; tells the client why not otherwise.
bool CanUse(int client)
{
	if (client <= 0 || !IsClientInGame(client)) {
		if (client == 0) {
			ReplyToCommand(client, "%sThis command can only be used in game.", TITAN_TAG_PLAIN);
		}
		return false;
	}
	if (!IsIdleServer()) {
		PrintToChat(client, PREFIX ... "Achievements can only be unlocked on the idle server.");
		return false;
	}
	if (!g_cvEnabled.BoolValue) {
		PrintToChat(client, PREFIX ... "Achievement unlocking is turned off on this server.");
		return false;
	}

	char flag[8];
	g_cvFlag.GetString(flag, sizeof(flag));
	if (flag[0] != '\0') {
		int bits = ReadFlagString(flag);
		if (bits != 0 && !CheckCommandAccess(client, "sm_mod_access", bits, true)) {
			PrintToChat(client, PREFIX ... "You do not have access to this command.");
			return false;
		}
	}

	if (IsUnlocking(client)) {
		PrintToChat(client, PREFIX ... "Unlocking is already running, please wait.");
		return false;
	}
	return true;
}

// First call asks for confirmation; a second call within CONFIRM_WINDOW confirms.
bool Confirmed(int client, PendingCommand command, const char[] name)
{
	float now = GetGameTime();
	if (g_Pending[client] == command && now - g_PendingTime[client] <= CONFIRM_WINDOW) {
		g_Pending[client] = Pending_None;
		return true;
	}
	g_Pending[client] = command;
	g_PendingTime[client] = now;
	PrintToChat(client, PREFIX ... "This unlocks achievements on your Steam profile and cannot be undone.");
	PrintToChat(client, PREFIX ... "Type \x07FFD700!%s\x07FFFFFF again within %d seconds to confirm.", name, RoundToFloor(CONFIRM_WINDOW));
	return false;
}

public Action Command_GiveItems(int client, int args)
{
	if (!CanUse(client) || !Confirmed(client, Pending_GiveItems, "giveitems")) {
		return Plugin_Handled;
	}

	PrintToChat(client, PREFIX ... "Unlocking achievements...");
	g_CurrentBatch[client] = ACHIEVEMENT_START;
	CreateTimer(BATCH_DELAY, Timer_ProcessBatch, GetClientUserId(client), TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

public Action Timer_ProcessBatch(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client <= 0 || !IsClientInGame(client)) {
		return Plugin_Stop;
	}

	int batchEnd = g_CurrentBatch[client] + BATCH_SIZE - 1;
	if (batchEnd > ACHIEVEMENT_END) {
		batchEnd = ACHIEVEMENT_END;
	}

	for (int id = g_CurrentBatch[client]; id <= batchEnd; id++) {
		Unlock(client, id);
	}

	int progress = ((g_CurrentBatch[client] - ACHIEVEMENT_START + BATCH_SIZE) * 100) / (ACHIEVEMENT_END - ACHIEVEMENT_START + 1);
	if (progress > 100) {
		progress = 100;
	}

	char bar[64];
	ProgressBar(progress, bar, sizeof(bar));
	SetHudTextParams(-1.0, 0.4, 5.0, 255, 100, 100, 255, 0, 0.0, 0.0, 0.0);
	ShowSyncHudText(client, g_HudSync, "UNLOCKING ACHIEVEMENTS\n\nProgress: %d%%\n\n[%s]", progress, bar);

	if (batchEnd >= ACHIEVEMENT_END) {
		SetHudTextParams(-1.0, 0.4, 3.0, 100, 255, 100, 255, 0, 0.0, 0.0, 0.0);
		ShowSyncHudText(client, g_HudSync, "DONE!\n\nThe achievements are unlocked.");
		PrintToChat(client, PREFIX ... "Unlocked: the general achievements and those of the class you play. \x07FFD700!giveall\x07FFFFFF does every class.");
		g_CurrentBatch[client] = 0;
		return Plugin_Stop;
	}

	g_CurrentBatch[client] += BATCH_SIZE;
	return Plugin_Continue;
}

public Action Command_GiveAll(int client, int args)
{
	if (!CanUse(client)) {
		return Plugin_Handled;
	}
	if (!IsPlayerAlive(client)) {
		PrintToChat(client, PREFIX ... "You must be alive to use this command.");
		return Plugin_Handled;
	}
	if (!Confirmed(client, Pending_GiveAll, "giveall")) {
		return Plugin_Handled;
	}

	// Not an idle target while unlocking (IsUnlocking), so before the respawn.
	g_IsIdle[client] = false;
	g_Step[client] = 0;
	g_RepeatIteration[client] = 0;
	g_OldClass[client] = TF2_GetPlayerClass(client);

	TF2_RespawnPlayer(client);
	PrintToChat(client, PREFIX ... "Unlocking achievements. You cannot move until it finishes (about %d seconds).",
		RoundToCeil(float(sizeof(g_Steps) * REPEAT_COUNT) * 0.2));

	CreateTimer(0.1, Timer_PrepNextStep, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

public Action Timer_PrepNextStep(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client <= 0 || !IsClientInGame(client) || g_Step[client] < 0) {
		return Plugin_Stop;
	}

	int step = g_Step[client];
	if (IsPlayerAlive(client)) {
		TF2_RemoveAllWeapons(client);
		SetEntityMoveType(client, MOVETYPE_NONE);
	}
	if (g_RequiredClass[step] != TFClass_Unknown) {
		TF2_SetPlayerClass(client, g_RequiredClass[step]);
	}

	int totalSteps = sizeof(g_Steps) * REPEAT_COUNT;
	int done = step * REPEAT_COUNT + g_RepeatIteration[client];
	int percent = (done * 100) / totalSteps;

	char bar[64];
	ProgressBar(percent, bar, sizeof(bar));
	SetHudTextParams(-1.0, 0.35, 5.0, 100, 200, 255, 255, 0, 0.0, 0.0, 0.0);
	ShowSyncHudText(client, g_HudSync,
		"UNLOCKING ALL ACHIEVEMENTS\n\nTotal progress: %d%%\n\nGroup: %s (%d/%d)\n\nPass: %d/%d\n\n%s",
		percent, g_StepNames[step], step + 1, sizeof(g_Steps),
		g_RepeatIteration[client] + 1, REPEAT_COUNT, bar);

	CreateTimer(0.1, Timer_DoNextStep, userid, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Stop;
}

public Action Timer_DoNextStep(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client <= 0 || !IsClientInGame(client) || g_Step[client] < 0) {
		return Plugin_Stop;
	}

	int step = g_Step[client];
	for (int id = g_Steps[step][0]; id <= g_Steps[step][1]; id++) {
		Unlock(client, id);
	}

	g_RepeatIteration[client]++;
	if (g_RepeatIteration[client] >= REPEAT_COUNT) {
		g_RepeatIteration[client] = 0;
		g_Step[client]++;

		if (g_Step[client] >= sizeof(g_Steps)) {
			SetHudTextParams(-1.0, 0.35, 5.0, 100, 255, 100, 255, 0, 0.0, 0.0, 0.0);
			ShowSyncHudText(client, g_HudSync, "UNLOCKING FINISHED!\n\nThe achievements are unlocked.");
			PrintToChat(client, PREFIX ... "Every achievement that can be unlocked this way has been unlocked.");
			g_Step[client] = -1;
			if (g_OldClass[client] != TFClass_Unknown) {
				TF2_SetPlayerClass(client, g_OldClass[client]);
			}
			if (IsPlayerAlive(client)) {
				TF2_RespawnPlayer(client); // their class, weapons and movement back
			}
			return Plugin_Stop;
		}
	}

	CreateTimer(0.1, Timer_PrepNextStep, userid, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Stop;
}

// Sends the AchievementEvent user message for one achievement id to this client only.
void Unlock(int client, int id)
{
	Handle bf = StartMessageOne("AchievementEvent", client, USERMSG_RELIABLE);
	if (bf == null) {
		return;
	}
	BfWriteShort(bf, id);
	BfWriteShort(bf, PROGRESS_COUNT);
	EndMessage();
}

void ProgressBar(int percent, char[] buffer, int maxlen)
{
	buffer[0] = '\0';
	int filled = percent / 5; // 20 cells = 100%
	if (filled > 20) {
		filled = 20;
	}
	for (int i = 0; i < 20; i++) {
		StrCat(buffer, maxlen, i < filled ? "#" : "-");
	}
}
