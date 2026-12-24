// titan-effects: battle cries (legacy titan/item/type/battlecall.sp).
// `bc`/`battlecall` opens the slot menu (`bc <1-8>` plays a slot); the
// voicemenu "2 1" also opens it (mediccry.sp).

#define BATTLECALL_DIR_FORMAT "Titan2.1/Content/Items/6/%s.mp3"

/** Battle cries played on this map (one log line at map end). */
static int g_iBattleCallPlays;

void BattleCall_Init()
{
	RegConsoleCmd("battlecall", Command_BattleCalls, "Play an equipped battle cry: battlecall [1-8]");
	RegConsoleCmd("bc", Command_BattleCalls, "Play an equipped battle cry: bc [1-8]");
}

void BattleCall_OnMapEnd()
{
	if (g_iBattleCallPlays > 0)
	{
		LogMessage("titan-effects: %d battle cries played on this map", g_iBattleCallPlays);
	}
	g_iBattleCallPlays = 0;
}

/** A random equipped slot (1-8), 0 when none is equipped. */
static int BattleCall_RandomSlot(int client)
{
	int slots[EFFECT_SLOTS];
	int count = 0;
	for (int i = 0; i < EFFECT_SLOTS; i++)
	{
		if (g_sBattleCall[client][i][0] != '\0')
		{
			slots[count++] = i + 1;
		}
	}
	return count > 0 ? slots[GetRandomInt(0, count - 1)] : 0;
}

public Action Command_BattleCalls(int client, int args)
{
	if (!Effects_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (!SlotMenu_Any(g_sBattleCall[client]))
	{
		PrintToChat(client, "%s You have no battle cry equipped. Equip one with !loadout.", CHAT_TAG);
		return Plugin_Handled;
	}
	if (args > 0)
	{
		char arg[8];
		GetCmdArg(1, arg, sizeof(arg));
		int slot = StringToInt(arg);
		if (slot >= 1 && slot <= EFFECT_SLOTS)
		{
			BattleCall_Play(client, slot);
		}
		else
		{
			PrintToChat(client, "%s Please use a number from 1 to 8 to indicate the battle cry slot you want to use, for example !bc 1.", CHAT_TAG);
		}
		return Plugin_Handled;
	}
	BattleCall_Menu(client);
	return Plugin_Handled;
}

/** Nothing equipped opens nothing: every "voicemenu 2 1" comes here too, with a shorter `time`. */
void BattleCall_Menu(int client, int time = SLOTMENU_TIME)
{
	if (!SlotMenu_Any(g_sBattleCall[client]))
	{
		return;
	}
	bool alive = IsPlayerAlive(client);
	Panel panel = SlotMenu_Panel("Battle Cries", g_sBattleCall[client], g_sBattleCallLabel[client], alive);
	panel.CurrentKey = SLOTMENU_KEY_MORE;
	panel.DrawItem("Random", alive ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	TitanMenu_PageEnd(panel, false, false);
	panel.Send(client, BattleCall_MenuHandler, time);
	delete panel;
}

public int BattleCall_MenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action != MenuAction_Select || !Effects_IsHuman(client))
	{
		return 0;
	}
	if (item >= 1 && item <= EFFECT_SLOTS)
	{
		BattleCall_Play(client, item);
		BattleCall_Menu(client);
	}
	else if (item == SLOTMENU_KEY_MORE)
	{
		BattleCall_Play(client, BattleCall_RandomSlot(client));
		BattleCall_Menu(client);
	}
	return 0;
}

/** Legacy Client_BattleCall (slot 1–8). */
void BattleCall_Play(int client, int slot)
{
	// The menu can still be open after a death.
	if (!IsPlayerAlive(client))
	{
		PrintToChat(client, "%s You must be alive to use a battle cry.", CHAT_TAG);
		return;
	}
	if (!Sound_CheckContent(client, "battle cries"))
	{
		return;
	}
	if (slot < 1 || slot > EFFECT_SLOTS || g_sBattleCall[client][slot - 1][0] == '\0')
	{
		PrintToChat(client, "%sYou do not have any items equipped in this slot.", C_RED);
		return;
	}
	char sound[PLATFORM_MAX_PATH];
	if (Voice_Resolve("battle", g_sBattleCall[client][slot - 1], TF2_GetPlayerClass(client), BATTLECALL_DIR_FORMAT, sound, sizeof(sound)))
	{
		Sound_Voice(sound, client);
		g_iBattleCallPlays++;
	}
}
