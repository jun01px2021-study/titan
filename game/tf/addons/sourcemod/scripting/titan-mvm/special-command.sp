// titan-mvm: sm_specialrobot while MvM runs (#1639, special.sp).

/** sm_specialrobot while MvM runs. Anything it does not know is answered with what it takes. */
Action Special_Command(int client, int args)
{
	char word[64], target[64];
	GetCmdArg(1, word, sizeof(word));
	if (args < 1 || StrEqual(word, "menu", false))
	{
		if (!Mvm_IsHuman(client))
		{
			Special_Usage(client);
			return Plugin_Handled;
		}
		SpecialMenu_Open(client);
		return Plugin_Handled;
	}
	if (StrEqual(word, "off", false))
	{
		GetCmdArg(2, target, sizeof(target));
		Special_Off(client, target);
		return Plugin_Handled;
	}
	int tier = Visitor_TierByName(word);
	bool random = StrEqual(word, "random", false);
	if (tier == CHARGE_NONE && !random)
	{
		Special_Usage(client);
		return Plugin_Handled;
	}
	if (!g_cvCharge.BoolValue)
	{
		Visitor_Reply(client, "Special robots are off here (titan_mvm_charge).");
		return Plugin_Handled;
	}
	int class = 0;
	int count = 0;
	bool giant = false;
	for (int index = 2; index <= args; index++)
	{
		GetCmdArg(index, word, sizeof(word));
		int number;
		int named = Special_Class(word);
		if (StrEqual(word, "giant", false))
		{
			giant = true;
		}
		else if (StringToIntEx(word, number) == strlen(word) && number >= 1 && number <= SPECIAL_MOST && count == 0)
		{
			count = number;
		}
		else if (named != 0 && class == 0)
		{
			class = named;
		}
		else if (StringToIntEx(word, number) != strlen(word) && !StrEqual(word, "random", false) && target[0] == '\0')
		{
			strcopy(target, sizeof(target), word);
		}
		else if (!StrEqual(word, "random", false))
		{
			Special_Usage(client);
			return Plugin_Handled;
		}
	}
	if (target[0] != '\0')
	{
		if (class != 0 || count != 0 || giant)
		{
			Special_Usage(client);
			return Plugin_Handled;
		}
		Special_Turn(client, tier, target);
		return Plugin_Handled;
	}
	if (giant && class != 0 && Titan_GiantHealth(class) == 0)
	{
		Visitor_Reply(client, "Giants are scout, soldier, demoman, heavy or pyro.");
		return Plugin_Handled;
	}
	Special_Bring(client, tier, class, count > 0 ? count : 1, giant);
	return Plugin_Handled;
}

/** "heavy", or its first letters from three on ("demo", "engi"); 0 for no class. */
int Special_Class(const char[] word)
{
	if (strlen(word) < 3)
	{
		return 0;
	}
	for (int class = 1; class < sizeof(g_sChargeClassNames); class++)
	{
		if (StrContains(g_sChargeClassNames[class], word, false) == 0)
		{
			return class;
		}
	}
	return 0;
}

static void Special_Usage(int client)
{
	Visitor_Reply(client, "sm_specialrobot <overclocked, australium, cursed or random> [class] [1-6] [giant] brings robots in.");
	Visitor_Reply(client, "With @aim, @blue or a robot's name in place of the class it turns living ones; off [@aim, @blue or name] undoes it.");
	Visitor_Reply(client, "Classes: scout, soldier, pyro, demoman, heavy, engineer, medic, sniper, spy.");
}

static int Special_RollTier(int tier)
{
	return tier != CHARGE_NONE ? tier : Charge_ForRoll(GetRandomInt(1, 100), true, Trait_On());
}

static void Special_Bring(int client, int tier, int class, int count, bool giant)
{
	static const int giants[] = { 1, 3, 4, 6, 7 }; // Titan_GiantHealth knows these
	int here = Special_Count();
	if (here + count > SPECIAL_MOST)
	{
		char full[128];
		FormatEx(full, sizeof(full), "At most %d at once: %d are here. sm_specialrobot off sends them away.", SPECIAL_MOST, here);
		Visitor_Reply(client, full);
		return;
	}
	int came = 0;
	int atAim = 0;
	for (int index = 0; index < count; index++)
	{
		int pick = class != 0 ? class : giant ? giants[GetRandomInt(0, sizeof(giants) - 1)] : GetRandomInt(1, 9);
		bool aimed = false;
		int robot = Special_Raise(client, Special_RollTier(tier), pick, giant, aimed);
		if (robot == 0)
		{
			break;
		}
		came++;
		atAim += aimed ? 1 : 0;
		LogAction(client, robot, "\"%L\" brought in special robot \"%N\"", client, robot);
	}
	if (came == 0)
	{
		LogAction(client, -1, "\"%L\" asked for %d special robots: no bot was free", client, count);
		Visitor_Reply(client, "No robot is free right now. Turn a living one with @aim, or try again in a moment.");
		return;
	}
	Times_StaffTest("sm_specialrobot brought robots in", CHEAT_SPAWNED);
	char text[192];
	FormatEx(text, sizeof(text), "Brought in %d of %d, %s. No XP, drops or progress for them, and the run is invalid.", came, count,
		atAim == came ? "where you aim" : atAim > 0 ? "some at the robot spawn, there was no room" : "at the robot spawn");
	Visitor_Reply(client, text);
}

static void Special_Turn(int client, int tier, const char[] target)
{
	int robots[MAXPLAYERS];
	int count = Special_Find(client, target, robots);
	if (count == 0)
	{
		Visitor_Reply(client, "No living robot there. Bosses, legends and Sentry Busters stay as they are.");
		return;
	}
	for (int index = 0; index < count; index++)
	{
		int rolled = Special_RollTier(tier);
		LogAction(client, robots[index], "\"%L\" turned robot \"%N\" %s", client, robots[index], g_sChargeNames[rolled]);
		Special_Give(robots[index], rolled);
	}
	Times_StaffTest("sm_specialrobot turned robots", CHEAT_SPAWNED);
	char text[160];
	FormatEx(text, sizeof(text), "Turned %d robot%s. No XP, drops or progress for them, and the run is invalid.", count, count == 1 ? "" : "s");
	Visitor_Reply(client, text);
}

/** Without a target: robots brought in leave, turned ones lose their tier. With one: those robots lose theirs. */
static void Special_Off(int client, const char[] target)
{
	int robots[MAXPLAYERS];
	int count = 0;
	int left = 0;
	if (target[0] != '\0')
	{
		count = Special_Find(client, target, robots);
	}
	else
	{
		left = Special_LeaveAll("staff sent it away");
		for (int robot = 1; robot <= MaxClients && count < sizeof(robots); robot++)
		{
			if (Special_IsForced(robot) && Mods_IsRobot(robot) && IsPlayerAlive(robot))
			{
				robots[count++] = robot;
			}
		}
	}
	int plain = 0;
	for (int index = 0; index < count; index++)
	{
		if (Special_Plain(robots[index]))
		{
			plain++;
			LogAction(client, robots[index], "\"%L\" took the tier off robot \"%N\"", client, robots[index]);
		}
		if (!Special_IsIn(robots[index]))
		{
			Special_Forget(robots[index]); // the wave's own robot again; one brought in still pays nothing
		}
	}
	if (plain + left == 0)
	{
		Visitor_Reply(client, "No special robot there.");
		return;
	}
	LogAction(client, -1, "\"%L\" sent %d special robots away and took the tier off %d", client, left, plain);
	Times_StaffTest("sm_specialrobot off");
	char text[96];
	FormatEx(text, sizeof(text), "%d left, %d lost their tier.", left, plain);
	Visitor_Reply(client, text);
}
