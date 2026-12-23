// titan-missions: draws the task of a quick kind (#1370) and checks what a
// player did against it. The texts follow the retired quick challenges.

#define SQ_BUILD_ANY 0
#define SQ_BUILD_SENTRY 1
#define SQ_BUILD_DISPENSER 2
#define SQ_BUILD_TELEPORTER 3

#define SQ_KILL_ANY 0
#define SQ_KILL_HEADSHOT 1
#define SQ_KILL_BACKSTAB 2
#define SQ_KILL_EXPLOSIVE 3
#define SQ_KILL_MELEE 4
#define SQ_KILL_TAUNT 5

#define SQ_PACK_HEALTH 0
#define SQ_PACK_AMMO 1

static const char s_sSqBuildTasks[][] = { "Build anything", "Build a Sentry Gun", "Build a Dispenser", "Build a Teleporter" };
static const char s_sSqBuildClasses[][] = { "obj_", "obj_sentrygun", "obj_dispenser", "obj_teleporter" };
static const char s_sSqKillTasks[][] = { "Get a kill", "Get a headshot kill", "Get a backstab kill", "Get an explosive kill", "Get a melee kill", "Get a taunt kill" };
static const char s_sSqPackTasks[][] = { "Pick up a health pack", "Pick up an ammo pack" };
static const char s_sSqPackClasses[][] = { "item_healthkit_", "item_ammopack_" };
static const char s_sSqPackSizes[][] = { "small", "medium", "full" };

/** This map has a pack of type `what`. */
static bool SideQuestQuick_HasPack(int what)
{
	char classname[32];
	for (int i = 0; i < sizeof(s_sSqPackSizes); i++)
	{
		FormatEx(classname, sizeof(classname), "%s%s", s_sSqPackClasses[what], s_sSqPackSizes[i]);
		if (FindEntityByClassname(-1, classname) != -1)
		{
			return true;
		}
	}
	return false;
}

/** The menu of a memory kind: the right answer first, then six wrong ones. */
static void SideQuestQuick_DrawMenu()
{
	char text[SQ_ASK_TEXT];
	char words[7][20];
	switch (g_iSqKind)
	{
		case SQ_KIND_MEMORY:
		{
			SideQuestWords_Classes(g_sSqQuickStudy, sizeof(g_sSqQuickStudy));
			SideQuestAsk_Add(g_sSqQuickStudy);
			SideQuestQuick_Fill();
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Which order was it?");
			strcopy(g_sSqGoal, SQ_GOAL_LEN, g_bSqRace ? "Remember the order of the classes, then pick it first" : "Remember the order of the classes, then pick it");
		}
		case SQ_KIND_SEEN:
		{
			SideQuestWords_Some(sizeof(words), g_sSqQuickStudy, sizeof(g_sSqQuickStudy));
			ExplodeString(g_sSqQuickStudy, " ", words, sizeof(words), sizeof(words[]));
			SideQuestAsk_Add(words[GetRandomInt(0, sizeof(words) - 1)]);
			SideQuestQuick_Fill();
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Which word was there?");
			strcopy(g_sSqGoal, SQ_GOAL_LEN, g_bSqRace ? "Remember the words, then be first to pick the one that was there" : "Remember the words, then pick the one that was there");
		}
		case SQ_KIND_UNSEEN:
		{
			SideQuestWords_Some(sizeof(words), g_sSqQuickStudy, sizeof(g_sSqQuickStudy));
			ExplodeString(g_sSqQuickStudy, " ", words, sizeof(words), sizeof(words[]));
			do
			{
				SideQuestWords_Some(1, text, sizeof(text));
			}
			while (SideQuestQuick_InStudy(text));
			SideQuestAsk_Add(text);
			for (int i = 0; i < SQ_ASK_MOST - 1; i++)
			{
				SideQuestAsk_Add(words[i]);
			}
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Which word was NOT there?");
			strcopy(g_sSqGoal, SQ_GOAL_LEN, g_bSqRace ? "Remember the words, then be first to pick the one that was not there" : "Remember the words, then pick the one that was not there");
		}
		case SQ_KIND_SENTENCE:
		{
			char word[20];
			char before[48];
			char after[48];
			SideQuestWords_Find(word, sizeof(word));
			SideQuestWords_Some(2, before, sizeof(before));
			SideQuestWords_Some(2, after, sizeof(after));
			FormatEx(text, sizeof(text), "%s %s %s", before, word, after);
			SideQuestAsk_Add(text);
			for (int i = 1; i < SQ_ASK_MOST; i++)
			{
				SideQuestWords_Some(5, text, sizeof(text));
				if (!SideQuestQuick_HasWord(text, word))
				{
					SideQuestAsk_Add(text);
				}
			}
			FormatEx(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Pick the line with the word '%s'", word);
			SideQuest_AskGoal(g_bSqRace, "find the line with the word in it", g_sSqGoal, SQ_GOAL_LEN);
		}
	}
}

/** Wrong answers for memory (other orders) and seen (words that were not there) until the menu is full. */
static void SideQuestQuick_Fill()
{
	char text[SQ_ASK_TEXT];
	int added = 1;
	for (int tries = 0; tries < 60 && added < SQ_ASK_MOST; tries++)
	{
		if (g_iSqKind == SQ_KIND_MEMORY)
		{
			SideQuestWords_Shuffle(g_sSqQuickStudy, text, sizeof(text));
		}
		else
		{
			SideQuestWords_Some(1, text, sizeof(text));
			if (SideQuestQuick_InStudy(text))
			{
				continue;
			}
		}
		if (!SideQuestAsk_Has(text))
		{
			SideQuestAsk_Add(text);
			added++;
		}
	}
}

/** `word` is a whole word of `line`. */
static bool SideQuestQuick_HasWord(const char[] line, const char[] word)
{
	char spaced[SQ_ASK_TEXT + 2];
	char find[24];
	FormatEx(spaced, sizeof(spaced), " %s ", line);
	FormatEx(find, sizeof(find), " %s ", word);
	return StrContains(spaced, find, false) != -1;
}

static bool SideQuestQuick_InStudy(const char[] word)
{
	return SideQuestQuick_HasWord(g_sSqQuickStudy, word);
}

/** The task, the answer and the goal text of g_iSqKind. False and `why` when it cannot run here. */
bool SideQuestQuick_Draw(char[] why, int maxlen)
{
	char text[96];
	switch (g_iSqKind)
	{
		case SQ_KIND_TYPEWORD:
		{
			SideQuestWords_Some(5, g_sSqQuickAnswer, sizeof(g_sSqQuickAnswer));
			FormatEx(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Type in chat: %s", g_sSqQuickAnswer);
			SideQuest_AskGoal(g_bSqRace, "type the words in chat", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_REVERSE:
		{
			SideQuestWords_Some(1, text, sizeof(text));
			SideQuest_Reverse(text, g_sSqQuickAnswer, sizeof(g_sSqQuickAnswer));
			FormatEx(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Type backwards in chat: %s", text);
			SideQuest_AskGoal(g_bSqRace, "type the word backwards in chat", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_MATH, SQ_KIND_MATHLONG:
		{
			int answer = g_iSqKind == SQ_KIND_MATH
				? SideQuest_MathShort(GetRandomInt(0, 3), GetRandomInt(0, 9999), GetRandomInt(0, 9999), text, sizeof(text))
				: SideQuest_MathLong(GetRandomInt(0, 3), GetRandomInt(0, 9999), GetRandomInt(0, 9999), GetRandomInt(0, 9999), text, sizeof(text));
			IntToString(answer, g_sSqQuickAnswer, sizeof(g_sSqQuickAnswer));
			FormatEx(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Answer in chat: %s", text);
			SideQuest_AskGoal(g_bSqRace, "answer the sum in chat", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_CLASS:
		{
			g_iSqQuickWhat = SideQuestWords_RareClass(text, sizeof(text));
			FormatEx(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Switch your class to %s", text);
			SideQuest_AskGoal(g_bSqRace, "switch to the class asked for", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_TAUNT:
		{
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), "Taunt now");
			SideQuest_AskGoal(g_bSqRace, "taunt", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_BUILD:
		{
			g_iSqQuickWhat = GetRandomInt(SQ_BUILD_ANY, SQ_BUILD_TELEPORTER);
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), s_sSqBuildTasks[g_iSqQuickWhat]);
			SideQuest_AskGoal(g_bSqRace, "build what is asked for", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_KILLTYPE:
		{
			g_iSqQuickWhat = GetRandomInt(SQ_KILL_ANY, SQ_KILL_TAUNT);
			if (!g_bSqRace && g_iSqQuickWhat != SQ_KILL_MELEE)
			{
				g_iSqQuickWhat = SQ_KILL_ANY; // the whole team does it: a kill every class can get
			}
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), s_sSqKillTasks[g_iSqQuickWhat]);
			SideQuest_AskGoal(g_bSqRace, "get the kill asked for", g_sSqGoal, SQ_GOAL_LEN);
		}
		case SQ_KIND_PACK:
		{
			g_iSqQuickWhat = GetRandomInt(SQ_PACK_HEALTH, SQ_PACK_AMMO);
			if (!SideQuestQuick_HasPack(g_iSqQuickWhat))
			{
				g_iSqQuickWhat = g_iSqQuickWhat == SQ_PACK_HEALTH ? SQ_PACK_AMMO : SQ_PACK_HEALTH;
			}
			if (!SideQuestQuick_HasPack(g_iSqQuickWhat))
			{
				strcopy(why, maxlen, "this map has no health or ammo packs");
				return false;
			}
			strcopy(g_sSqQuickTask, sizeof(g_sSqQuickTask), s_sSqPackTasks[g_iSqQuickWhat]);
			SideQuest_AskGoal(g_bSqRace, "pick up the pack asked for", g_sSqGoal, SQ_GOAL_LEN);
		}
		default:
		{
			SideQuestQuick_DrawMenu();
		}
	}
	return true;
}

/** The finished building is the one asked for. */
bool SideQuestQuick_IsBuilding(int entity)
{
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return false;
	}
	char classname[32];
	GetEntityClassname(entity, classname, sizeof(classname));
	return StrContains(classname, s_sSqBuildClasses[g_iSqQuickWhat]) == 0 && !StrEqual(classname, "obj_attachment_sapper");
}

/** The pack touched is of the type asked for. */
bool SideQuestQuick_IsPack(int entity)
{
	char classname[32];
	GetEntityClassname(entity, classname, sizeof(classname));
	return StrContains(classname, s_sSqPackClasses[g_iSqQuickWhat]) == 0;
}

/** The kill is of the type asked for. */
bool SideQuestQuick_IsKill(int attacker, int customkill, int inflictor, int damagebits)
{
	switch (g_iSqQuickWhat)
	{
		case SQ_KILL_HEADSHOT:
		{
			return SideQuest_IsHeadshot(customkill);
		}
		case SQ_KILL_BACKSTAB:
		{
			return customkill == TF_CUSTOM_BACKSTAB;
		}
		case SQ_KILL_EXPLOSIVE:
		{
			return (damagebits & DMG_BLAST) != 0;
		}
		case SQ_KILL_MELEE:
		{
			return SideQuestWager_IsMelee(attacker, inflictor);
		}
		case SQ_KILL_TAUNT:
		{
			return SideQuestQuick_IsTauntKill(customkill);
		}
	}
	return true;
}

static bool SideQuestQuick_IsTauntKill(int customkill)
{
	switch (customkill)
	{
		case TF_CUSTOM_TAUNT_HADOUKEN, TF_CUSTOM_TAUNT_HIGH_NOON, TF_CUSTOM_TAUNT_FENCING, TF_CUSTOM_TAUNT_ARROW_STAB, TF_CUSTOM_TAUNT_GRENADE,
			TF_CUSTOM_TAUNT_BARBARIAN_SWING, TF_CUSTOM_TAUNT_UBERSLICE, TF_CUSTOM_TAUNT_ENGINEER_SMASH, TF_CUSTOM_TAUNT_ENGINEER_ARM, TF_CUSTOM_TAUNT_ARMAGEDDON:
		{
			return true;
		}
	}
	return false;
}
