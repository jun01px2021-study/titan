// titan-consumables: the Kill Feed Glow (titantf/titan#935). Until the map ends, the
// kills of the user show the icon of the look they picked and its words after
// their name.
//
// Done like the kill feed of the legends (titan-legends/killfeed.sp, #864): the
// game's own event goes on unchanged to every plugin, the log and the scores, with
// its broadcast turned off, and a copy goes to the screen of each human. The icons
// ship with TF2 (scripts/mod_textures.txt), the words use the event's own
// `assister_fallback`, which the game shows when nobody assisted.
// - With an assist only the icon changes, so nobody loses their name in the line.
// - The marks of a crit, a killstreak, a domination and a feigned death are copied,
//   so a Dead Ringer looks like any other kill.
// - A legend, a robot guest and a player who is a boss keep their own line.
//
// One look per player and map. It is lost when the user leaves.

#define KILLGLOW_PICK_SECONDS 20

static const char s_sGlowIcons[][] = {
	"mannpower_king", "mannpower_supernova", "firedeath", "pumpkindeath", "spellbook_bats", "spellbook_skeleton",
};

static const char s_sGlowWords[][] = {
	"Crowned", "Supernova", "On Fire", "Pumpkin Smash", "Bat Swarm", "Bone Zone",
};

/* Fields of player_death (TF2 modevents.res), as in titan-legends/killfeed.sp. */
static const char s_sGlowInts[][] = {
	"userid", "victim_entindex", "inflictor_entindex", "attacker", "weaponid", "damagebits", "customkill",
	"assister", "stun_flags", "death_flags", "silent_kill", "playerpenetratecount", "kill_streak_total",
	"kill_streak_wep", "kill_streak_assist", "kill_streak_victim", "ducks_streaked", "duck_streak_total",
	"duck_streak_assist", "duck_streak_victim", "rocket_jump", "weapon_def_index", "crit_type",
};
static const char s_sGlowStrings[][] = { "weapon", "weapon_logclassname", "assister_fallback" };

static int s_iGlowLook[MAXPLAYERS + 1];  // row of the lists above + 1, 0 = off
static int s_iGlowLines[MAXPLAYERS + 1]; // shown so far, for the log

/** Hooked after the hooks of nuke.sp, world.sp and luck.sp that correct the killer. */
void KillGlow_Init()
{
	HookEvent("player_death", KillGlow_OnDeathPre, EventHookMode_Pre);
}

/** Refusals before the picker and before the consume: the Kill Feed Glow is not spent. */
bool KillGlow_CheckUsable(int client)
{
	if (s_iGlowLook[client] != 0)
	{
		Titan_PrintPlain(client, "\x07FF4040Your Kill Feed Glow is on until the map ends. The item was not consumed.");
		return false;
	}
	return true;
}

/** The picker: the words of each look, as the kill feed shows them. */
void KillGlow_Choose(int client, int slot)
{
	Menu menu = new Menu(KillGlow_PickHandler);
	Titan_MenuTitle(menu, "Kill Feed Glow\n \nPick a look. Your kills show its icon and these\nwords after your name until the map ends.");
	char info[16], line[64];
	for (int i = 0; i < sizeof(s_sGlowWords); i++)
	{
		Format(info, sizeof(info), "%d|%d", slot, i);
		Format(line, sizeof(line), "%N + %s", client, s_sGlowWords[i]);
		menu.AddItem(info, line);
	}
	menu.Display(client, KILLGLOW_PICK_SECONDS);
}

public int KillGlow_PickHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[16];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		int slot = StringToInt(info);
		if (sep != -1 && Slots_StillUsable(client, slot, KILLGLOW_FUNCTION))
		{
			Slots_Emit(client, slot, 0, info[sep + 1]);
		}
	}
	else if (action == MenuAction_Cancel && param != MenuCancel_Disconnected && Cons_IsHuman(client))
	{
		Titan_PrintPlain(client, "No look was picked. The item was not consumed.");
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Applied consume. `choice` is the row of the look. False = refund. */
bool KillGlow_Apply(int client, const char[] choice)
{
	int look = StringToInt(choice);
	if (s_iGlowLook[client] != 0 || choice[0] == '\0' || look < 0 || look >= sizeof(s_sGlowWords))
	{
		LogMessage("Kill Feed Glow: %L gets the item back (look \"%s\")", client, choice);
		return false;
	}
	s_iGlowLook[client] = look + 1;
	s_iGlowLines[client] = 0;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s turned on a \x0700AA4CKill Feed Glow\x01 for this map: \x07FFD700%s\x01!", name, s_sGlowWords[look]);
	LogMessage("Kill Feed Glow: %L shows \"%s\" with the icon %s", client, s_sGlowWords[look], s_sGlowIcons[look]);
	return true;
}

/** titan-legends writes the lines of its legends and of players who are one. */
static bool KillGlow_IsLegend(int client)
{
	return GetFeatureStatus(FeatureType_Native, "TitanLegends_IsNeutral") == FeatureStatus_Available
		&& TitanLegends_IsNeutral(client);
}

public Action KillGlow_OnDeathPre(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (!Cons_IsHuman(attacker) || s_iGlowLook[attacker] == 0 || event.BroadcastDisabled)
	{
		return Plugin_Continue; // most kills, or another plugin already wrote this line
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim == 0 || victim == attacker || PlayerBoss_IsOn(attacker) || KillGlow_IsLegend(attacker) || KillGlow_IsLegend(victim))
	{
		return Plugin_Continue;
	}
	Event copy = CreateEvent("player_death", true);
	if (copy == null)
	{
		return Plugin_Continue;
	}
	for (int i = 0; i < sizeof(s_sGlowInts); i++)
	{
		copy.SetInt(s_sGlowInts[i], event.GetInt(s_sGlowInts[i]));
	}
	char value[64];
	for (int i = 0; i < sizeof(s_sGlowStrings); i++)
	{
		event.GetString(s_sGlowStrings[i], value, sizeof(value));
		copy.SetString(s_sGlowStrings[i], value);
	}
	// `value` is the assister_fallback here: the game has none for a normal kill.
	int look = s_iGlowLook[attacker] - 1;
	copy.SetInt("customkill", 0); // a headshot or backstab would bring its own icon
	copy.SetString("weapon", s_sGlowIcons[look]);
	if (value[0] == '\0' && GetClientOfUserId(event.GetInt("assister")) == 0)
	{
		copy.SetInt("assister", -1);
		copy.SetString("assister_fallback", s_sGlowWords[look]);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client))
		{
			copy.FireToClient(client);
		}
	}
	copy.Cancel();
	event.BroadcastDisabled = true;
	if (s_iGlowLines[attacker]++ == 0)
	{
		LogMessage("Kill Feed Glow: the first line of %L is shown", attacker);
	}
	return Plugin_Continue;
}

void KillGlow_ResetClient(int client)
{
	if (s_iGlowLook[client] != 0)
	{
		s_iGlowLook[client] = 0;
		LogMessage("Kill Feed Glow: over for slot %d after %d kills, the user left or the map ended", client, s_iGlowLines[client]);
	}
}

void KillGlow_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		KillGlow_ResetClient(client);
	}
}
