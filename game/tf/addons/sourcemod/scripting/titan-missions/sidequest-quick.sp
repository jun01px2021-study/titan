// titan-missions: the quick kinds (#1370), the retired quick challenges as
// team contracts: a few seconds to get ready, then one small task for both
// teams, and the first player to do it wins it for their team. With one team
// playing everyone who does it in time is paid (sidequest-coop.sp, #1663).
//   typeword  type the five words in chat
//   reverse   type the word backwards in chat (#180)
//   math      a sum of two numbers in chat
//   mathlong  a sum of three numbers in chat
//   class     switch to the named class
//   taunt     taunt
//   build     build a building (any, or the named one)
//   killtype  a kill of the called type
//   pack      pick up a health or ammo pack
//   memory    remember the order of four classes, then pick it in the menu
//   seen      remember seven words, then pick the one that was there
//   unseen    remember seven words, then pick the one that was not there
//   sentence  pick the sentence with the word in it
// The tasks are drawn in sidequest-quick-types.sp, the words are in
// sidequest-quick-words.sp, the menu is sidequest-ask.sp and the clock is
// titan_sidequests_quick_seconds.

#define SQ_QUICK_LEAD 5.0   // seconds to get ready
#define SQ_QUICK_STUDY 10.0 // seconds to remember

#define SQ_QUICK_OFF 0
#define SQ_QUICK_READY 1
#define SQ_QUICK_REMEMBER 2
#define SQ_QUICK_OPEN 3

static int s_iSqQuickPhase = SQ_QUICK_OFF;
static float s_flSqQuickNext;    // engine time (game clock) of the next phase
char g_sSqQuickTask[96];         // "7 x 8 = ?", the task the panel and chat show
char g_sSqQuickStudy[96];        // what to remember, "" for a kind without it
char g_sSqQuickAnswer[96];       // the chat answer, "" for a kind without one
int g_iSqQuickWhat;              // the class, building, kill type or pack asked for

void SideQuestQuick_Init()
{
	HookEvent("player_changeclass", SideQuestQuick_OnClass);
	HookEvent("player_builtobject", SideQuestQuick_OnBuilt);
	HookEntityOutput("item_healthkit_small", "OnPlayerTouch", SideQuestQuick_OnPack);
	HookEntityOutput("item_healthkit_medium", "OnPlayerTouch", SideQuestQuick_OnPack);
	HookEntityOutput("item_healthkit_full", "OnPlayerTouch", SideQuestQuick_OnPack);
	HookEntityOutput("item_ammopack_small", "OnPlayerTouch", SideQuestQuick_OnPack);
	HookEntityOutput("item_ammopack_medium", "OnPlayerTouch", SideQuestQuick_OnPack);
	HookEntityOutput("item_ammopack_full", "OnPlayerTouch", SideQuestQuick_OnPack);
}

void SideQuestQuick_Reset()
{
	s_iSqQuickPhase = SQ_QUICK_OFF;
	g_sSqQuickAnswer[0] = '\0';
	g_sSqQuickStudy[0] = '\0';
	SideQuestAsk_Clear();
}

bool SideQuestQuick_Setup(char[] why, int maxlen)
{
	SideQuestQuick_Reset();
	if (!SideQuestQuick_Draw(why, maxlen))
	{
		return false;
	}
	s_iSqQuickPhase = SQ_QUICK_READY;
	s_flSqQuickNext = GetGameTime() + SQ_QUICK_LEAD;
	return true;
}

/** The task opens: chat for everyone, and the menu for a memory kind. */
static void SideQuestQuick_Open()
{
	s_iSqQuickPhase = SQ_QUICK_OPEN;
	Titan_PrintPlainAll("%sGo\x01: %s", QL_COLOR_MYTHIC, g_sSqQuickTask);
	if (SideQuest_IsMenuKind(g_iSqKind))
	{
		SideQuestAsk_Open(g_sSqQuickTask, SideQuest_Left());
	}
}

int SideQuestQuick_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (g_iSqKillsWinner != 0)
	{
		return SideQuestRace_Decide(g_iSqKillsWinner, why, whyLen);
	}
	if (s_iSqQuickPhase != SQ_QUICK_OPEN && GetGameTime() >= s_flSqQuickNext)
	{
		if (s_iSqQuickPhase == SQ_QUICK_READY && g_sSqQuickStudy[0] != '\0')
		{
			s_iSqQuickPhase = SQ_QUICK_REMEMBER;
			s_flSqQuickNext = GetGameTime() + SQ_QUICK_STUDY;
		}
		else
		{
			SideQuestQuick_Open();
		}
	}
	switch (s_iSqQuickPhase)
	{
		case SQ_QUICK_REMEMBER:
		{
			// Never in chat: it would still be there when the menu asks.
			FormatEx(status, maxlen, "Remember: %s", g_sSqQuickStudy);
			PrintCenterTextAll("Remember: %s", g_sSqQuickStudy);
		}
		case SQ_QUICK_OPEN:
		{
			strcopy(status, maxlen, g_sSqQuickTask);
		}
		default:
		{
			strcopy(status, maxlen, "Get ready");
		}
	}
	bool open = s_iSqQuickPhase == SQ_QUICK_OPEN;
	bool over = timeUp || (open && SideQuest_IsMenuKind(g_iSqKind) && SideQuestAsk_Tick());
	if (!g_bSqRace)
	{
		if (SideQuestCoop_Decide(over, why, whyLen) > 0)
		{
			return 1;
		}
		if (open)
		{
			SideQuestCoop_Progress(status, maxlen);
		}
	}
	if (over)
	{
		strcopy(why, whyLen, timeUp ? "nobody did it in time" : "nobody got it right");
		return -1;
	}
	return 0;
}

/** `kind` runs and its task is open. */
static bool SideQuestQuick_Asks(int kind)
{
	return g_iSqKind == kind && s_iSqQuickPhase == SQ_QUICK_OPEN;
}

/** A chat line (OnClientSayCommand_Post): the answer to a word, a sum or a menu's question. */
void SideQuestQuick_OnSay(int client, const char[] text)
{
	SideQuestAsk_OnSay(client, text);
	if (s_iSqQuickPhase == SQ_QUICK_OPEN && client > 0 && SideQuest_SameAnswer(text, g_sSqQuickAnswer))
	{
		SideQuestKills_First(client);
	}
}

/** A player began to taunt (TFCond_Taunting). */
void SideQuestQuick_OnTaunt(int client)
{
	if (SideQuestQuick_Asks(SQ_KIND_TAUNT))
	{
		SideQuestKills_First(client);
	}
}

public void SideQuestQuick_OnClass(Event event, const char[] name, bool dontBroadcast)
{
	if (SideQuestQuick_Asks(SQ_KIND_CLASS) && event.GetInt("class") == g_iSqQuickWhat)
	{
		SideQuestKills_First(GetClientOfUserId(event.GetInt("userid")));
	}
}

public void SideQuestQuick_OnBuilt(Event event, const char[] name, bool dontBroadcast)
{
	if (SideQuestQuick_Asks(SQ_KIND_BUILD) && SideQuestQuick_IsBuilding(event.GetInt("index")))
	{
		SideQuestKills_First(GetClientOfUserId(event.GetInt("userid")));
	}
}

public void SideQuestQuick_OnPack(const char[] output, int caller, int activator, float delay)
{
	if (SideQuestQuick_Asks(SQ_KIND_PACK) && SideQuestQuick_IsPack(caller))
	{
		SideQuestKills_First(activator);
	}
}

/** A kill while a quick kind runs. */
void SideQuestQuick_OnDeath(int victim, int attacker, int customkill, int inflictor, int damagebits)
{
	if (SideQuestQuick_Asks(SQ_KIND_KILLTYPE) && SideQuestKills_IsEnemyKill(victim, attacker)
		&& SideQuestQuick_IsKill(attacker, customkill, inflictor, damagebits))
	{
		SideQuestKills_First(attacker);
	}
}
