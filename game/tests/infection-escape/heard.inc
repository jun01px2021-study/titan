// Part of infection-escape-test.sp: what the mode plays, and what counts for contracts.

// What the mode plays

public Action Sound_Before(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH], int &entity, int &channel,
	float &volume, int &level, int &pitch, int &flags, char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	static float last[2];
	if (g_bTest)
	{
		g_iBefore++;
		return Plugin_Continue;
	}
	int which = StrEqual(sample, "mvm/mvm_tank_start.wav") ? 0 : StrEqual(sample, "mvm/mvm_used_powerup.wav") ? 1 : -1;
	if (which != -1 && GetEngineTime() - last[which] > 5.0) // the game plays it once for every player
	{
		last[which] = GetEngineTime();
		LogMessage("Escape test: sound: %s", which == 0 ? "the robots are here" : "the way out is open");
	}
	if (Plays(entity) && GetClientTeam(entity) == BLU && strncmp(sample, "player/footsteps/", 17) == 0)
	{
		g_iRobotSteps++;
	}
	return Plugin_Continue;
}

/** Behind the mode's own hook. SourceMod plays a changed sound at once and asks no hook after it, so this one only
 *  sees what the mode left alone. */
public Action Sound_After(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH], int &entity, int &channel,
	float &volume, int &level, int &pitch, int &flags, char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (g_bTest && strncmp(sample, "mvm/", 4) != 0 && strncmp(sample, "vo/mvm/", 7) != 0)
	{
		g_iAfter++;
	}
	return Plugin_Continue;
}

public Action Command_Sound(int args)
{
	char tag[24];
	GetCmdArg(1, tag, sizeof(tag));
	if (!g_bAfter)
	{
		g_bAfter = true;
		AddNormalSoundHook(Sound_After);
	}
	Say(tag, "human", Find(RED, -1));
	Say(tag, "robot", Find(BLU, -1));
	RemoveNormalSoundHook(Sound_After); // the next one is behind the mode's hook again
	g_bAfter = false;
	return Plugin_Handled;
}

/** A step and a line of voice from `client`, as the game plays them. */
void Say(const char[] tag, const char[] who, int client)
{
	if (!client)
	{
		LogMessage("Escape test: say %s %s: nobody", tag, who);
		return;
	}
	char line[PLATFORM_MAX_PATH], robot[PLATFORM_MAX_PATH];
	FormatEx(line, sizeof(line), "vo/%s_%s", s_sClasses[ClassOf(client)], s_sLine);
	FormatEx(robot, sizeof(robot), "vo/mvm/norm/%s_mvm_%s", s_sClasses[ClassOf(client)], s_sLine);
	PrecacheSound("player/footsteps/concrete1.wav");
	PrecacheSound(line);
	int steps[2], voice[2];
	Play("player/footsteps/concrete1.wav", client, SNDCHAN_BODY, steps);
	Play(line, client, SNDCHAN_VOICE, voice);
	int table = FindStringTable("soundprecache"), ready = 0;
	char step[PLATFORM_MAX_PATH];
	for (int i = 1; i <= 18; i++)
	{
		FormatEx(step, sizeof(step), "mvm/player/footsteps/robostep_%02d.wav", i);
		ready += FindStringIndex(table, step) != INVALID_STRING_INDEX ? 1 : 0;
	}
	LogMessage("Escape test: say %s %s: step asked %d left alone %d, voice asked %d left alone %d; robot steps ready %d, this robot voice ready %d",
		tag, who, steps[0], steps[1], voice[0], voice[1], ready, FindStringIndex(table, robot) != INVALID_STRING_INDEX);
}

void Play(const char[] sample, int client, int channel, int heard[2])
{
	g_iBefore = 0;
	g_iAfter = 0;
	g_bTest = true;
	EmitSoundToAll(sample, client, channel);
	g_bTest = false;
	heard[0] = g_iBefore;
	heard[1] = g_iAfter;
}

// What counts for contracts

public void Titan_OnLaw(int client, const char[] code, int amount, int client2, int extra)
{
	if (!StrEqual(code, "kill") && !StrEqual(code, "win_round"))
	{
		return;
	}
	char mode[96], key[128];
	TitanMode_GetGamemode(mode, sizeof(mode));
	FormatEx(key, sizeof(key), "%s %d %s", code, GetClientTeam(client), mode);
	if (g_hLaw.SetValue(key, 1, false))
	{
		LogMessage("Escape test: law: %s by a Person on team %d in \"%s\"", code, GetClientTeam(client), mode);
	}
}
