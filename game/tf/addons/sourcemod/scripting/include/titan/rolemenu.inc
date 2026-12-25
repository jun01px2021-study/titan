// The role filters of a list menu, for !skins and the lost trails (titantf/titan#1683, first made for #1444):
// a menu of groups ("Free Skins (35)", "Titan+ Skins (120)"), then one list per group. A locked item is in its
// list with "(Titan+)" behind the name and can be chosen: the answer says how to get it.
// The plugins keep who may have what, their own rows and their titles.
#if defined _titan_rolemenu_included
 #endinput
#endif
#define _titan_rolemenu_included

#include <sourcemod>
#include <titan/common/tag>
#include <titan/menu>

enum { GROUP_FREE, GROUP_PLUS, GROUP_STAFF, GROUP_COUNT };

char g_GroupName[GROUP_COUNT][] = { "Free", "Titan+", "Staff" };

/** What stands behind the name of a locked item: the role that unlocks it. */
#define ROLEMENU_LOCKED " (%s)"
#define ROLEMENU_EQUIPPED " ✓"

/** The name of a group's list: "Free Pets". */
stock void RoleMenu_GroupTitle(char[] out, int maxlen, int group, const char[] things)
{
	FormatEx(out, maxlen, "%s %s", g_GroupName[group], things);
}

/** One row per group that has items, "Free Pets (35)". The row's info is the group number. */
stock void RoleMenu_AddGroups(Menu menu, const char[] things, const int count[GROUP_COUNT])
{
	char info[8], text[64];
	for (int group = 0; group < GROUP_COUNT; group++)
	{
		if (count[group] == 0)
			continue;
		IntToString(group, info, sizeof info);
		FormatEx(text, sizeof text, "%s %s (%d)", g_GroupName[group], things, count[group]);
		menu.AddItem(info, text);
	}
}

/**
 * The text of an item: its name, then the lock or the equipped mark. With a `width` a long name is cut to
 * that many visible characters with the marks still whole (#1679); 0 leaves the name as it is.
 */
stock void RoleMenu_Label(char[] out, int maxlen, const char[] name, int group, bool allowed, bool equipped = false, int width = 0)
{
	char mark[32], text[192];
	int marked = 0; // visible characters: the check mark is one of three bytes
	if (equipped)
	{
		strcopy(mark, sizeof mark, ROLEMENU_EQUIPPED);
		marked = 2;
	}
	if (!allowed)
	{
		Format(mark, sizeof mark, "%s" ... ROLEMENU_LOCKED, mark, g_GroupName[group]);
		marked += strlen(g_GroupName[group]) + 3;
	}
	if (width > marked)
		TitanMenu_Fit(text, sizeof text, name, width - marked);
	else
		strcopy(text, sizeof text, name);
	FormatEx(out, maxlen, "%s%s", text, mark);
}

/** The answer to a player who picks a locked item. `known`: the account is loaded, so the lock is no guess. */
stock void RoleMenu_Refuse(int client, const char[] name, const char[] thing, int group, bool known)
{
	if (group != GROUP_PLUS)
		PrintToChat(client, TITAN_TAG ... "%s is for staff only.", name);
	else if (known)
		PrintToChat(client, TITAN_TAG ... "%s is a Titan+ %s. Get Titan+ at titan.tf/plus or type /plus.", name, thing);
	else
		PrintToChat(client, TITAN_TAG ... "%s is a Titan+ %s and your account is still loading. Try again in a moment.", name, thing);
}
