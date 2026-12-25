// Helpers of buffs-test.sp (titantf/titan#2006): joining, cash, buying, attributes, damage and waves.

bool Here(int bot)
{
	return bot > 0 && IsClientInGame(bot) && IsPlayerAlive(bot);
}

/** TF2 counts no bot before a wave, so for TF2 these two are players. The robots cannot hurt them. */
void Player(int bot, bool mortal)
{
	if (bot > 0 && IsClientInGame(bot))
	{
		SetEntityFlags(bot, GetEntityFlags(bot) & ~FL_FAKECLIENT);
		if (IsPlayerAlive(bot) && !mortal)
		{
			SetEntProp(bot, Prop_Data, "m_takedamage", 0);
		}
	}
}

/** The way a player joins: TF2 looks up what they spent. */
void Join(int bot, TFClassType class)
{
	if (bot < 1 || !IsClientInGame(bot))
	{
		return;
	}
	SetEntityFlags(bot, GetEntityFlags(bot) & ~FL_FAKECLIENT);
	FakeClientCommand(bot, "jointeam auto");
	if (GetClientTeam(bot) != 2)
	{
		LogMessage("UPTEST %N was not let on RED by jointeam (team %d)", bot, GetClientTeam(bot));
		ChangeClientTeam(bot, 2);
	}
	TF2_SetPlayerClass(bot, class);
	TF2_RespawnPlayer(bot);
}

void Script(int entity, const char[] code)
{
	SetVariantString(code);
	AcceptEntityInput(entity, "RunScriptCode", entity, entity);
}

void Gift(int bot, int amount)
{
	char code[64];
	FormatEx(code, sizeof(code), "self.RemoveCurrency(%d)", -amount);
	Script(bot, code);
}

int Cash(int bot)
{
	return GetEntProp(bot, Prop_Send, "m_nCurrency");
}

/** `cost` 0: it must not be sold. */
void Buy(int bot, const char[] what, int cost)
{
	int before = Cash(bot);
	FakeClientCommand(bot, "sm_buffs %s", what);
	int paid = before - Cash(bot);
	Check(paid == cost, "%N %s %s: paid %d, should be %d", bot, cost > 0 ? "buys" : "cannot buy", what, paid, cost);
}

void Near(float value, float want, const char[] what)
{
	Check(FloatAbs(value - want) < 0.011, "%s: %.3f, should be %.3f", what, value, want);
}

float Attribute(int bot, const char[] attr)
{
	char code[256];
	FormatEx(code, sizeof(code), "EntIndexToHScript(%d).KeyValueFromFloat(\"speed\", self.GetCustomAttribute(\"%s\", %.1f))", g_iOut, attr, NO_ATTR);
	SetEntPropFloat(g_iOut, Prop_Data, "m_flSpeed", 0.0);
	Script(bot, code);
	return GetEntPropFloat(g_iOut, Prop_Data, "m_flSpeed");
}

/** Buys a player upgrade of TF2's own list as the station does. What it cost, 0 when TF2 did not sell it. */
int Upgrade(int bot, const char[] attr)
{
	KeyValues list = new KeyValues("upgrades");
	int place = -1, count = 0;
	char name[64];
	if (list.ImportFromFile("scripts/items/mvm_upgrades.txt"))
	{
		for (int group = 0; group < 2 && place == -1; group++)
		{
			list.Rewind();
			if (!list.JumpToKey(group == 0 ? "ItemUpgrades" : "PlayerUpgrades") || !list.GotoFirstSubKey())
			{
				continue;
			}
			do
			{
				list.GetString("attribute", name, sizeof(name));
				if (group == 1 && StrEqual(name, attr))
				{
					place = count;
				}
				count++;
			}
			while (place == -1 && list.GotoNextKey());
		}
	}
	delete list;
	int before = Cash(bot);
	SetEntProp(bot, Prop_Send, "m_bInUpgradeZone", 1);
	Send(bot, "MvM_UpgradesBegin", -1);
	Send(bot, "MVM_Upgrade", place);
	Send(bot, "MvM_UpgradesDone", -1);
	SetEntProp(bot, Prop_Send, "m_bInUpgradeZone", 0);
	LogMessage("UPTEST \"%s\" is place %d of the list", attr, place);
	return before - Cash(bot);
}

void Send(int bot, const char[] command, int place)
{
	KeyValues kv = new KeyValues(command);
	if (place >= 0)
	{
		kv.JumpToKey("upgrade", true);
		kv.SetNum("itemslot", -1);
		kv.SetNum("upgrade", place);
		kv.SetNum("count", 1);
		kv.Rewind();
	}
	FakeClientCommandKeyValues(bot, kv);
	delete kv;
}

int Robot()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && GetClientTeam(client) == 3 && IsPlayerAlive(client))
		{
			return client;
		}
	}
	return 0;
}

/** What a hit of 10 comes down to after every hook. */
float Hit(int victim, int attacker)
{
	if (victim < 1 || attacker < 1)
	{
		return 0.0;
	}
	g_fDamage = 0.0;
	SDKHook(victim, SDKHook_OnTakeDamagePost, OnHit);
	SDKHooks_TakeDamage(victim, attacker, attacker, 10.0, DMG_BULLET, -1, NULL_VECTOR, NULL_VECTOR, false);
	SDKUnhook(victim, SDKHook_OnTakeDamagePost, OnHit);
	return g_fDamage;
}

public void OnHit(int victim, int attacker, int inflictor, float damage, int damagetype)
{
	g_fDamage = damage;
}

bool Fighting()
{
	int resource = FindEntityByClassname(-1, "tf_objective_resource");
	return GameRules_GetRoundState() == RoundState_RoundRunning && resource != -1 && !GetEntProp(resource, Prop_Send, "m_bMannVsMachineBetweenWaves");
}

void StartWave()
{
	FakeClientCommand(g_iScout, "tournament_player_readystate 1");
	FakeClientCommand(g_iEngineer, "tournament_player_readystate 1");
	FindConVar("tf_mvm_min_players_to_start").IntValue = 0;
	GameRules_SetProp("m_bAwaitingReadyRestart", 0);
	GameRules_SetPropFloat("m_flRestartRoundTime", GetGameTime() + 1.0);
}

void LoseWave()
{
	int win = CreateEntityByName("game_round_win");
	DispatchKeyValue(win, "TeamNum", "3");
	DispatchKeyValue(win, "force_map_reset", "1");
	DispatchSpawn(win);
	AcceptEntityInput(win, "RoundWin");
}
