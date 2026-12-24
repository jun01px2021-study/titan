// titan-mvm: what makes an MvM run invalid (#1831): sv_cheats, another game speed, a skipped wave and
// every command of titan/cheat-commands.inc, typed or from the admin menu. Times_Cheat (times.sp)
// does the rest.

static ConVar s_cvTimesCheats;
static ConVar s_cvTimesSpeed;

// Commands that move the mission on: on the list of cheats too, but this file asks when they count.
static const char s_sTimesSkip[][] = { "tf_mvm_jump_to_wave", "tf_mvm_nextwave", "tf_mvm_force_victory", "tf_mvm_checkpoint" };

void TimesCheats_Init()
{
	s_cvTimesCheats = FindConVar("sv_cheats");
	if (s_cvTimesCheats != null)
	{
		s_cvTimesCheats.AddChangeHook(Times_OnCheats);
	}
	s_cvTimesSpeed = FindConVar("host_timescale");
	if (s_cvTimesSpeed != null)
	{
		s_cvTimesSpeed.AddChangeHook(Times_OnCheats);
	}
	char command[32];
	for (int i = 0; i < Cheat_Count(); i++)
	{
		Cheat_Command(i, command, sizeof(command));
		AddCommandListener(Times_OnCheatCommand, command);
	}
	for (int i = 0; i < sizeof(s_sTimesSkip); i++)
	{
		AddCommandListener(Times_OnSkipCommand, s_sTimesSkip[i]);
	}
}

/** Settings that are a cheat for as long as they are on. */
void TimesCheats_Check()
{
	if (s_cvTimesCheats != null && s_cvTimesCheats.BoolValue)
	{
		Times_Cheat(CHEAT_CHEATS, "sv_cheats");
	}
	if (s_cvTimesSpeed != null && s_cvTimesSpeed.FloatValue != 1.0)
	{
		Times_Cheat(CHEAT_SPEED, "host_timescale");
	}
}

public void Times_OnCheats(ConVar convar, const char[] oldValue, const char[] newValue)
{
	TimesCheats_Check();
}

public Action Times_OnCheatCommand(int client, const char[] command, int args)
{
	if (Mvm_Playing())
	{
		Times_Cheat(Cheat_Check(client, command, args), command);
	}
	return Plugin_Continue;
}

/** SourceMod's own admin menu runs no command: its log line tells what it did. */
public Action OnLogAction(Handle source, Identity ident, int client, int target, const char[] message)
{
	if (client > 0 && ident == Identity_Plugin && Mvm_Playing())
	{
		Times_Cheat(Cheat_FromLog(message), "admin menu");
	}
	return Plugin_Continue;
}

public Action Times_OnSkipCommand(int client, const char[] command, int args)
{
	if (args < 2)
	{
		CashCarry_OnJump(); // without a share of the money to start with, everyone keeps their cash
	}
	if (client == 0 || (s_cvTimesCheats != null && s_cvTimesCheats.BoolValue))
	{
		Times_Cheat(CHEAT_SKIPPED, command);
	}
	return Plugin_Continue;
}
