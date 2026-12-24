// titan-consumables: Royale Emote and Royale Emote Shuffle (titantf/titan#287).
// The user picks one of TF2's own effects from a menu, and every emote they use
// has it around it until they leave or the map changes. The Shuffle (Mythic) also
// has Random, a new effect for each emote. titan-effects keeps the choice
// (TitanEffects_SetRoyaleEmote) and titan-hud draws it like the effect of an
// Unusual emote: the particle comes and goes with each emote.
// Both items wait for the server's answer (Results_WaitsForResult).
// Looks only: off in boss modes, Slender Fortress, Prop Hunt and Deathrun.

#define ROYALE_NATIVE "TitanEffects_SetRoyaleEmote"
#define ROYALE_CHAT "\x07FFD700Royale Emote\x01"

bool RoyaleEmote_Is(const char[] fn)
{
	return StrEqual(fn, ROYALEEMOTE_FUNCTION) || StrEqual(fn, ROYALEEMOTE_MYTHIC_FUNCTION);
}

bool RoyaleEmote_ModeAllows()
{
	return Gamemode_IsNormalMode();
}

/** titan-effects has the choice and titan-hud the drawing. */
static bool RoyaleEmote_Ready()
{
	return g_bHud && GetFeatureStatus(FeatureType_Native, ROYALE_NATIVE) == FeatureStatus_Available;
}

/** The effect a menu pick stands for; ROYALE_NONE when `fn` does not offer it. */
static int RoyaleEmote_Pick(const char[] fn, const char[] choice)
{
	int effect = StringToInt(choice);
	if (effect == ROYALE_RANDOM)
	{
		return StrEqual(fn, ROYALEEMOTE_MYTHIC_FUNCTION) ? ROYALE_RANDOM : ROYALE_NONE;
	}
	return Royale_IsEffect(effect) ? effect : ROYALE_NONE;
}

/** Refusals before the menu and again before the consume: the item is not spent. */
bool RoyaleEmote_CheckUsable(int client)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
		return false;
	}
	if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
		return false;
	}
	if (!RoyaleEmote_Ready())
	{
		Titan_PrintPlain(client, "\x07FF4040Royale Emotes are not available on this server right now. The item was not consumed.");
		return false;
	}
	return true;
}

/** The pick menu; the consume is sent once an effect is chosen. */
void RoyaleEmote_Choose(int client, int slot, const char[] fn)
{
	Menu menu = new Menu(RoyaleEmote_MenuHandler);
	int current = TitanEffects_GetRoyaleEmote(client);
	Titan_MenuTitle(menu, "Royale Emote: pick the effect around your emotes\nIt stays until you leave or the map changes.%s",
		current == ROYALE_NONE ? "" : "\nIt replaces the one you have on now.");
	char info[16], title[ROYALE_TITLE_LEN];
	if (StrEqual(fn, ROYALEEMOTE_MYTHIC_FUNCTION))
	{
		FormatEx(info, sizeof(info), "%d|%d", slot, ROYALE_RANDOM);
		menu.AddItem(info, "Random: a new one for each emote", current == ROYALE_RANDOM ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	for (int effect = 1; effect <= ROYALE_EFFECTS; effect++)
	{
		FormatEx(info, sizeof(info), "%d|%d", slot, effect);
		Royale_Title(effect, title, sizeof(title));
		menu.AddItem(info, title, current == effect ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	menu.Display(client, 30);
}

public int RoyaleEmote_MenuHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[16], fn[64];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		int slot = StringToInt(info);
		strcopy(fn, sizeof(fn), g_sSlotFunction[client][slot - 1]);
		// The slot may hold another item by now, also the other Royale Emote.
		if (!RoyaleEmote_Is(fn) || RoyaleEmote_Pick(fn, info[sep + 1]) == ROYALE_NONE)
		{
			Titan_PrintPlain(client, "\x07FF4040You no longer have this item in that slot. Nothing was consumed.");
		}
		else if (Slots_StillUsable(client, slot, fn))
		{
			Slots_Emit(client, slot, 0, info[sep + 1]);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Confirmed consume. False = refund. */
bool RoyaleEmote_Apply(int client, const char[] fn, const char[] choice)
{
	int effect = RoyaleEmote_Pick(fn, choice);
	if (effect == ROYALE_NONE || !IsPlayerAlive(client) || GetClientTeam(client) < 2 || !RoyaleEmote_ModeAllows()
		|| !RoyaleEmote_Ready() || TitanEffects_GetRoyaleEmote(client) == effect)
	{
		return false;
	}
	TitanEffects_SetRoyaleEmote(client, effect);
	char name[TITAN_CHAT_NAME_BYTES], title[ROYALE_TITLE_LEN];
	TitanChat_StyledName(client, name, sizeof(name));
	if (effect == ROYALE_RANDOM)
	{
		strcopy(title, sizeof(title), "Random");
		Titan_PrintPlainAll("%s used a %s: each of their emotes now has a new random effect!", name, ROYALE_CHAT);
	}
	else
	{
		Royale_Title(effect, title, sizeof(title));
		Titan_PrintPlainAll("%s used a %s: their emotes now have the effect %s!", name, ROYALE_CHAT, title);
	}
	LogMessage("Royale Emote: %L has the effect %s around their emotes until they leave or the map changes", client, title);
	return true;
}

/** Plugin unload. titan-effects itself forgets the choice of a player who leaves, and of all at a map change. */
void RoyaleEmote_RemoveAll()
{
	if (GetFeatureStatus(FeatureType_Native, ROYALE_NATIVE) != FeatureStatus_Available)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client))
		{
			TitanEffects_SetRoyaleEmote(client, ROYALE_NONE);
		}
	}
}
