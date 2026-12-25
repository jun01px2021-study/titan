// titan-chat: voice commands in chat (legacy titan/function/block.sp,
// UserMsg_VoiceSubtitle; #50, #337, #747). The game's own "(Voice) name: MEDIC!"
// line is replaced by one with the player's chat name (title, tags, name
// colour), sent to the same teammates. One line per player every
// VOICE_COOLDOWN seconds; the voice sound itself is untouched. The command's
// text is the game's own (#Voice_Menu_*), so each player reads it in their
// language. `voiceChat` hides the lines, `botChat` hides the bots' lines, and a
// muted player's lines are not shown to whoever muted them.
// A Voice Line Message item (#302) puts its own text, written by staff, in the
// line of one voice command: Thanks!, or one of the third menu from Battle Cry
// to Good Job. The game prints no line at all for that menu, so there a line
// shows only with an item, to the teammates who can hear the player.

#define VOICE_COOLDOWN 3.0
#define VOICE_ITEMS 9

// voicemenu <menu> <item>, VOICE_ITEMS per menu; "" keeps the game's own line.
static const char g_sVoiceTokens[][] =
{
	"#Voice_Menu_Medic", "#Voice_Menu_Thanks", "#Voice_Menu_Go", "#Voice_Menu_MoveUp", "#Voice_Menu_Left",
	"#Voice_Menu_Right", "#Voice_Menu_Yes", "#Voice_Menu_No", "",
	"#Voice_Menu_Incoming", "#Voice_Menu_CloakedSpy", "#Voice_Menu_SentryAhead", "#Voice_Menu_TeleporterHere",
	"#Voice_Menu_DispenserHere", "#Voice_Menu_SentryHere", "#Voice_Menu_ActivateCharge", "#Voice_Menu_ChargeReady", "",
	"#Voice_Menu_Help", "#Voice_Menu_BattleCry", "#Voice_Menu_Cheers", "#Voice_Menu_Jeers", "#Voice_Menu_Positive",
	"#Voice_Menu_Negative", "#Voice_Menu_NiceShot", "#Voice_Menu_GoodJob", ""
};

// The voice commands with a Voice Line Message slot (rows of g_sVoiceTokens)
// and their slots, in the order of VOICE_LINE_SLOTS in @hype/contracts.
static const int g_iVoiceLineItems[] = { 1, 19, 20, 21, 22, 23, 24, 25 };
static const char g_sVoiceLineSlots[][] =
{
	TITAN_FX_SLOT_VOICETHANKS, TITAN_FX_SLOT_VOICEBATTLECRY, TITAN_FX_SLOT_VOICECHEERS, TITAN_FX_SLOT_VOICEJEERS,
	TITAN_FX_SLOT_VOICEPOSITIVE, TITAN_FX_SLOT_VOICENEGATIVE, TITAN_FX_SLOT_VOICENICESHOT, TITAN_FX_SLOT_VOICEGOODJOB
};

static int g_iVoiceUser[MAXPLAYERS + 1];
static float g_flVoiceLast[MAXPLAYERS + 1];

void Voice_Init()
{
	AddCommandListener(Listener_VoiceLine, "voicemenu");
	UserMsg id = GetUserMessageId("VoiceSubtitle");
	if (id == INVALID_MESSAGE_ID)
	{
		LogError("Voice commands: no VoiceSubtitle message, the game's own lines stay");
		return;
	}
	HookUserMessage(id, Hook_VoiceSubtitle, true);
}

/** The Voice Line Message worn on a voice command; false when there is none. */
static bool Voice_ItemText(int client, int index, char[] color, int colorLen, char[] text, int textLen)
{
	if (Chat_IsGagged(client))
	{
		return false;
	}
	for (int i = 0; i < sizeof(g_iVoiceLineItems); i++)
	{
		if (g_iVoiceLineItems[i] == index)
		{
			return TitanFx_Read(client, g_sVoiceLineSlots[i], TITAN_FX_VOICE_LINE_MAX, false, color, colorLen, text, textLen);
		}
	}
	return false;
}

/** The third menu from Battle Cry on, where the game prints no line of its own. */
public Action Listener_VoiceLine(int client, const char[] command, int args)
{
	if (args < 2 || client < 1 || client > MaxClients || !IsClientInGame(client) || IsFakeClient(client) || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	char arg[8];
	GetCmdArg(1, arg, sizeof(arg));
	int menu = StringToInt(arg);
	GetCmdArg(2, arg, sizeof(arg));
	int item = StringToInt(arg);
	if (menu != 2 || item < 1 || item >= VOICE_ITEMS)
	{
		return Plugin_Continue;
	}
	int index = menu * VOICE_ITEMS + item;
	char color[TITAN_FX_COLOR_LEN], text[TITAN_FX_TEXT_LEN];
	if (!Voice_ItemText(client, index, color, sizeof(color), text, sizeof(text)))
	{
		return Plugin_Continue;
	}
	float at[3];
	GetClientEyePosition(client, at);
	int players[MAXPLAYERS];
	int count = GetClientsInRange(at, RangeType_Audibility, players, sizeof(players));
	Voice_Queue(client, index, players, count);
	return Plugin_Continue;
}

/** One line for these players, unless the player's last one was just now. */
static void Voice_Queue(int client, int index, const int[] players, int count)
{
	int userid = GetClientUserId(client);
	float now = GetEngineTime();
	if (g_iVoiceUser[client] == userid && now - g_flVoiceLast[client] < VOICE_COOLDOWN)
	{
		return;
	}
	g_iVoiceUser[client] = userid;
	g_flVoiceLast[client] = now;
	// A user message cannot be sent from inside a message hook: deliver next frame.
	DataPack pack = new DataPack();
	pack.WriteCell(userid);
	pack.WriteCell(index);
	pack.WriteCell(count);
	for (int i = 0; i < count; i++)
	{
		pack.WriteCell(GetClientUserId(players[i]));
	}
	RequestFrame(Frame_VoiceLine, pack);
}

public Action Hook_VoiceSubtitle(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	int client = msg.ReadByte();
	int menu = msg.ReadByte();
	int item = msg.ReadByte();
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || menu < 0 || menu > 2 || item < 0 || item >= VOICE_ITEMS)
	{
		return Plugin_Continue;
	}
	int index = menu * VOICE_ITEMS + item;
	if (g_sVoiceTokens[index][0] == '\0')
	{
		return Plugin_Continue;
	}
	Voice_Queue(client, index, players, count);
	return Plugin_Handled;
}

/** "(Voice)" in the colour of the player's name (sponsor pink, name dye, team). */
static void Voice_Color(int client, char[] out, int maxlen)
{
	int team = GetClientTeam(client);
	if (Cache_IsSponsor(client))
	{
		strcopy(out, maxlen, C_SPONSOR);
	}
	else if (g_Cache[client].nameDyeRed[0] != '\0' && (team == 2 || team == 3))
	{
		Format(out, maxlen, "\x07%s", team == 2 ? g_Cache[client].nameDyeRed : g_Cache[client].nameDyeBlu);
	}
	else
	{
		strcopy(out, maxlen, team == 2 ? C_TEAM_RED : (team == 3 ? C_TEAM_BLU : C_WHITE));
	}
}

public void Frame_VoiceLine(DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	int index = pack.ReadCell();
	int count = pack.ReadCell();
	int[] targets = new int[count + 1];
	int sendTo = 0;
	bool bot = client > 0 && IsFakeClient(client);
	for (int i = 0; i < count; i++)
	{
		int target = GetClientOfUserId(pack.ReadCell());
		if (client == 0 || target == 0 || !IsClientInGame(target) || IsFakeClient(target)
			|| GetClientTeam(target) != GetClientTeam(client) || (target != client && IsClientMuted(target, client)))
		{
			continue;
		}
		Cache_RefreshSettings(target);
		if (!g_Cache[target].voiceChat || (bot && !g_Cache[target].botChat))
		{
			continue;
		}
		targets[sendTo++] = target;
	}
	delete pack;
	if (sendTo == 0)
	{
		return;
	}
	char color[16], name[CHAT_MAX_NAME], line[CHAT_MAX_FORMATTED];
	Voice_Color(client, color, sizeof(color));
	Format_Name(client, name, sizeof(name));
	// %s3 is the item's text, or filled in by each client from the localised
	// #Voice_Menu_* token.
	char itemColor[TITAN_FX_COLOR_LEN], text[TITAN_FX_TEXT_LEN];
	if (Voice_ItemText(client, index, itemColor, sizeof(itemColor), text, sizeof(text)))
	{
		Format(line, sizeof(line), "\x01%s(Voice) %s%s: \x07%s%%s3", color, name, C_WHITE, itemColor);
	}
	else
	{
		strcopy(text, sizeof(text), g_sVoiceTokens[index]);
		Format(line, sizeof(line), "\x01%s(Voice) %s%s: %%s3", color, name, C_WHITE);
	}
	// The message also holds the item's text and three empty ones.
	Titan_FitChatLine(line, TITAN_CHAT_PRINT_BYTES - 1 - strlen(text));
	Handle msg = StartMessageEx(GetUserMessageId("SayText2"), targets, sendTo, USERMSG_RELIABLE | USERMSG_BLOCKHOOKS);
	if (msg == null)
	{
		return;
	}
	BfWrite bf = UserMessageToBfWrite(msg);
	bf.WriteByte(client);
	bf.WriteByte(false);
	bf.WriteString(line);
	bf.WriteString("");
	bf.WriteString("");
	bf.WriteString(text);
	bf.WriteString("");
	EndMessage();
}
