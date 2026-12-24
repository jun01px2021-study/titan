// titan-consumables: Simon Says (#1245). Starts a game of "Titan.TF says" for
// everyone alive on both teams. The game, its rules, its reward and its log
// are titan-missions' (titan-missions/sidequest-simon.sp), one game with the
// random team contracts and sm_titansays; this file only asks for a start.
// Refused (not spent) during the server cooldown
// (titan_consumables_simon_cooldown, from the last use) and whenever the game
// cannot start: another team contract, a vote or a boss fight runs, the round
// is not on, too few players, or a server without titan-missions. A start that
// fails after the consume is refunded. Off in MvM, Attack on Teufort and
// Dodgeball (Slots_ModeAllows).

/** titan-missions: may a paid game start now? `why` when not, as part of a sentence. */
native bool TitanMissions_SimonCanStart(char[] why, int maxlen);
/** titan-missions: starts it. False and `why` when it did not. */
native bool TitanMissions_SimonStart(char[] why, int maxlen);

static int s_iSimonAt; // GetTime() of the last start (0 = never)

/** titan-missions says it can start; else `why`. */
static bool Simon_CanStart(char[] why, int maxlen)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanMissions_SimonCanStart") != FeatureStatus_Available
		|| GetFeatureStatus(FeatureType_Native, "TitanMissions_SimonStart") != FeatureStatus_Available)
	{
		strcopy(why, maxlen, "this server does not run it");
		return false;
	}
	return TitanMissions_SimonCanStart(why, maxlen);
}

/** Refusals before the consume: Simon Says is not spent. */
bool Simon_CheckUsable(int client)
{
	int left = Cons_CooldownLeft(s_iSimonAt, g_cvSimonCooldown);
	if (left > 0)
	{
		Cons_PrintCooldown(client, "Simon Says", left);
		return false;
	}
	char why[96];
	if (!Simon_CanStart(why, sizeof(why)))
	{
		Titan_PrintPlain(client, "\x07FF4040Simon Says cannot start: %s. The item was not consumed.", why);
		return false;
	}
	return true;
}

/** After the consume. False = it did not start (refund). */
bool Simon_Apply(int client)
{
	char why[96];
	if (Cons_CooldownLeft(s_iSimonAt, g_cvSimonCooldown) > 0)
	{
		return false; // someone else's started while this one was being used
	}
	if (!Simon_CanStart(why, sizeof(why)) || !TitanMissions_SimonStart(why, sizeof(why)))
	{
		LogMessage("Simon Says: %L could not start it: %s", client, why);
		return false;
	}
	s_iSimonAt = GetTime();
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s\x01 used \x07FF69B4Simon Says\x01. Follow every call that starts with \"Titan.TF says\"!", name);
	LogMessage("Simon Says: %L started a game of Titan.TF says", client);
	return true;
}
