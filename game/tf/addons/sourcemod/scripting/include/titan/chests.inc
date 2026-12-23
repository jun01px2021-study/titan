// Whether a player can open chests on this server (titantf/titan#1670): the one
// check behind the "Open your chest now?" question and every way a chest opens
// (the question's Yes, !chests, the store hub, "Use" in the inventory), so the
// question is never asked where the opening is refused.
//
// Opening a chest is behind the 18+ gate of titan/arcade.inc, like on the
// website, but it runs as `store.use`, which needs the server's `value` right
// and not its `casino` right. Where a server has only one of the two, the
// `arcade` section says what goes for chests in `chests` (game-contract
// domains/casino-arcade.ts): `open`, `confirm`, `under18` or `off`. Without
// that field chests follow the casino gate. A fragment has no 18+ gate: it
// opens wherever chests can.
#if defined _titan_chests_included
 #endinput
#endif
#define _titan_chests_included

#include <titan/arcade>

/** Chests can't be opened on this server: where they can. */
#define TITAN_CHEST_REFUSAL "Open chests at " ... TITAN_COLOR_GOLD ... "titan.tf/inventory" ... TITAN_COLOR_DEFAULT ... ", not on this server."

/** What the live `arcade` section says about chests. */
enum TitanChestRule
{
	TitanChestRule_Arcade = 0, // nothing (or no live section): the casino gate decides
	TitanChestRule_Open,       // confirmed 18 or older
	TitanChestRule_Confirm,    // no 18+ answer yet; this server can't store one
	TitanChestRule_Minor,      // the stored answer is under 18
	TitanChestRule_Off         // this server can't open chests
};

/** The `chests` rule of one live `arcade` section (null: none). */
stock TitanChestRule TitanChest_RuleSection(JSONObject section)
{
	char rule[16];
	if (section == null || !section.HasKey("chests") || !section.GetString("chests", rule, sizeof(rule)))
	{
		return TitanChestRule_Arcade;
	}
	if (StrEqual(rule, "open"))
	{
		return TitanChestRule_Open;
	}
	if (StrEqual(rule, "confirm"))
	{
		return TitanChestRule_Confirm;
	}
	return StrEqual(rule, "under18") ? TitanChestRule_Minor : TitanChestRule_Off;
}

/** Whether the player's live sections are here and titan.tf answers. */
stock bool TitanChest_IsLive(int client)
{
	return TitanArcade_IsHuman(client) && LibraryExists(TITAN_API_LIBRARY) && TitanAPI_IsOnline()
		&& TitanAPI_IsPlayerLoaded(client) && !TitanAPI_IsPlayerFromCache(client);
}

/** The `chests` rule for this player; TitanChestRule_Arcade while nothing is live. */
stock TitanChestRule TitanChest_Rule(int client)
{
#if defined TITAN_LIVETEST
	if (TitanArcade_TestState(client) >= 0)
	{
		return TitanChestRule_Arcade;
	}
#endif
	if (!TitanChest_IsLive(client))
	{
		return TitanChestRule_Arcade;
	}
	JSONObject section = view_as<JSONObject>(TitanAPI_GetJSON(client, "arcade"));
	TitanChestRule rule = TitanChest_RuleSection(section);
	delete section;
	return rule;
}

/**
 * The shared check: whether this player can open a chest (or a supply
 * `fragment`) here and now. When not, `why` is the reason.
 */
stock bool TitanChest_Check(int client, bool fragment, TitanArcadeWhy &why)
{
	why = TitanArcadeWhy_Server;
	TitanChestRule rule = TitanChest_Rule(client);
	if (rule == TitanChestRule_Off)
	{
		return false;
	}
	if (!fragment && TitanArcade_State(client) == TitanArcade_Allowed)
	{
		return true;
	}
	switch (rule)
	{
		case TitanChestRule_Open:
		{
			return true;
		}
		case TitanChestRule_Confirm:
		{
			why = TitanArcadeWhy_Confirm;
			return fragment;
		}
		case TitanChestRule_Minor:
		{
			why = TitanArcadeWhy_Minor;
			return fragment;
		}
	}
	why = TitanArcade_Why(client);
	return fragment && why != TitanArcadeWhy_Server && TitanChest_IsLive(client);
}

/**
 * Whether to ask "Open your chest now?": the chest opens, or the player only
 * has the in-game 18+ question left to answer.
 */
stock bool TitanChest_CanOffer(int client, bool fragment = false)
{
	TitanArcadeWhy why;
	return TitanChest_Check(client, fragment, why) || why == TitanArcadeWhy_Ask;
}

/**
 * Before a chest (or a supply `fragment`) opens: true when it may; otherwise
 * false after one chat line with the reason, or the 18+ question, after which
 * `command` runs.
 */
stock bool TitanChest_CanOpen(int client, bool fragment = false, const char[] command = "")
{
	TitanArcadeWhy why;
	if (TitanChest_Check(client, fragment, why))
	{
		if (!fragment)
		{
			TitanArcade_LogPass(client);
		}
		return true;
	}
	if (!TitanArcade_IsHuman(client))
	{
		return false;
	}
	TitanArcade_Recheck(client);
	if (why == TitanArcadeWhy_Server)
	{
		Titan_PrintToChat(client, "%s", TITAN_CHEST_REFUSAL);
		LogMessage("[chests] #%d refused: this server can't open chests", GetClientUserId(client));
	}
	else if (TitanChest_Rule(client) != TitanChestRule_Arcade)
	{
		char line[128];
		TitanArcade_Line(why, line, sizeof(line));
		Titan_PrintToChat(client, "%s", line);
		LogMessage("[chests] #%d refused: %s", GetClientUserId(client),
			why == TitanArcadeWhy_Minor ? "said under 18" : "not confirmed 18+");
	}
	else
	{
		TitanArcade_Refuse(client, command, SM_REPLY_TO_CHAT);
	}
	return false;
}

/**
 * The first line of a chest command, like TitanArcade_Command: where the
 * casino gate does not decide about chests, TitanChest_CanOpen does.
 */
stock bool TitanChest_Command(int client, Action &result)
{
	if (TitanArcade_IsHuman(client)
		&& (TitanChest_Rule(client) != TitanChestRule_Arcade || TitanArcade_Why(client) == TitanArcadeWhy_Server))
	{
		result = Plugin_Handled;
		return TitanChest_CanOpen(client);
	}
	return TitanArcade_Command(client, result);
}
