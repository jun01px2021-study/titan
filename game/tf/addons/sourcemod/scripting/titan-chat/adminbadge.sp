// titan-chat: the role icons before a name in chat (#1241, `profile.chatIcons`)
// and the admin XP rank of staff (#1164, `profile.adminBadge`).
// Staff wear their admin rank's icon (a coloured star, with sparkles from
// Marshal up) or the plain staff star, contributors their contributor level's
// icon: the level badges of #1240 as chat glyphs (★ ☆ ✦ ✧). The API sends each
// icon as parts (`color` RRGGBB, `glyph`) and leaves out what a player hides in
// their settings (#1242), so what arrives is drawn. Titles never show in chat,
// only over the head (#945, titan-hud).
// Staff viewers (admin flag `b`, override `sm_adminlevel`) also see the admin
// level after the staff icon ("★7"): Say_Broadcast sends them their own copy of
// the line. `!adminlevel` lists the rank and level of the staff in game (staff only).
// Rank colours of the list as on the website (components/admin-xp/rank-badge.tsx),
// Recruit a lighter grey to read on the dark chat.

#define ADMIN_BADGE_MAX 64
#define CHAT_ICON_PARTS 3

static const char g_sAdminRanks[][] = { "recruit", "warden", "sentinel", "marshal", "overseer", "paragon" };
static const char g_sAdminRankColors[][] = { "9CA3AF", "2B7FD0", "0F9488", "C2621A", "8A45EE", "B8860B" };

void AdminBadge_Init()
{
	RegAdminCmd("sm_adminlevel", AdminBadge_Command, ADMFLAG_GENERIC, "sm_adminlevel - admin XP rank and level of the staff in game");
}

/**
 * One icon of `profile.chatIcons` as colour codes: "\x07RRGGBB★\x07RRGGBB✧", or ""
 * without one. Server text, still never trusted as format text: a colour must be
 * six hex digits and colour bytes are taken out of a glyph.
 */
static void AdminBadge_LoadIcon(int client, const char[] path, char[] out, int maxlen)
{
	out[0] = '\0';
	int parts = TitanAPI_GetArrayLength(client, path);
	if (parts > CHAT_ICON_PARTS)
	{
		parts = CHAT_ICON_PARTS;
	}
	char key[64], color[16], glyph[16], piece[32];
	for (int i = 0; i < parts; i++)
	{
		FormatEx(key, sizeof(key), "%s.%d.color", path, i);
		if (!TitanAPI_GetString(client, key, color, sizeof(color)) || strlen(color) != 6 || !Titan_IsValidHex(color))
		{
			continue;
		}
		FormatEx(key, sizeof(key), "%s.%d.glyph", path, i);
		if (!TitanAPI_GetString(client, key, glyph, sizeof(glyph)))
		{
			continue;
		}
		Chat_StripColorBytes(glyph);
		if (glyph[0] == '\0')
		{
			continue;
		}
		FormatEx(piece, sizeof(piece), "\x07%s%s", color, glyph);
		StrCat(out, maxlen, piece);
	}
}

/** Read `profile.chatIcons` and `profile.adminBadge` into the cache (rank "" = no badge). */
void AdminBadge_Load(int client, ChatCache c)
{
	AdminBadge_LoadIcon(client, "profile.chatIcons.staff", c.staffIcon, sizeof(c.staffIcon));
	AdminBadge_LoadIcon(client, "profile.chatIcons.contributor", c.contributorIcon, sizeof(c.contributorIcon));
	c.adminLevel = 0;
	c.adminRankName[0] = '\0';
	if (!TitanAPI_GetString(client, "profile.adminBadge.rank", c.adminRank, sizeof(c.adminRank))
		|| !TitanAPI_GetString(client, "profile.adminBadge.rankName", c.adminRankName, sizeof(c.adminRankName)))
	{
		c.adminRank[0] = '\0';
		c.adminRankName[0] = '\0';
		return;
	}
	Chat_StripColorBytes(c.adminRankName);
	if (c.adminRank[0] == '\0' || c.adminRankName[0] == '\0')
	{
		c.adminRank[0] = '\0';
		return;
	}
	int level;
	if (TitanAPI_GetInt(client, "profile.adminBadge.level", level) && level > 0)
	{
		c.adminLevel = level;
	}
}

/** True when `viewer` sees admin levels (staff: flag `b`, override `sm_adminlevel`). */
bool AdminBadge_IsStaffViewer(int viewer)
{
	return CheckCommandAccess(viewer, "sm_adminlevel", ADMFLAG_GENERIC, false);
}

static void AdminBadge_Color(const char[] rank, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sAdminRankColors[0]);
	for (int i = 0; i < sizeof(g_sAdminRanks); i++)
	{
		if (StrEqual(rank, g_sAdminRanks[i]))
		{
			strcopy(out, maxlen, g_sAdminRankColors[i]);
			return;
		}
	}
}

/** "[Rank] " / "[Rank Lv N] " in the rank colour (the !adminlevel list), or "" without a badge. */
void AdminBadge_Format(int client, bool withLevel, char[] out, int maxlen)
{
	out[0] = '\0';
	if (g_Cache[client].adminRank[0] == '\0')
	{
		return;
	}
	char color[8];
	AdminBadge_Color(g_Cache[client].adminRank, color, sizeof(color));
	if (withLevel && g_Cache[client].adminLevel > 0)
	{
		Format(out, maxlen, "\x07%s[%s Lv %d] ", color, g_Cache[client].adminRankName, g_Cache[client].adminLevel);
	}
	else
	{
		Format(out, maxlen, "\x07%s[%s] ", color, g_Cache[client].adminRankName);
	}
}

/** The role icons before the name: staff icon, contributor icon, then a space; "" without any. */
void AdminBadge_Icons(int client, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_Cache[client].staffIcon);
	StrCat(out, maxlen, g_Cache[client].contributorIcon);
	if (out[0] != '\0')
	{
		StrCat(out, maxlen, " ");
	}
}

/**
 * The staff viewers' copy of a chat line of `client`: the staff icon in `line`
 * with the admin level after it. False (and `out` untouched) when it reads the same.
 */
bool AdminBadge_StaffLine(int client, const char[] line, char[] out, int maxlen)
{
	if (g_Cache[client].adminLevel <= 0 || g_Cache[client].staffIcon[0] == '\0')
	{
		return false;
	}
	char withLevel[ADMIN_BADGE_MAX];
	FormatEx(withLevel, sizeof(withLevel), "%s%d", g_Cache[client].staffIcon, g_Cache[client].adminLevel);
	strcopy(out, maxlen, line);
	return ReplaceStringEx(out, maxlen, g_Cache[client].staffIcon, withLevel) != -1;
}

public Action AdminBadge_Command(int client, int args)
{
	int shown;
	char badge[ADMIN_BADGE_MAX];
	for (int target = 1; target <= MaxClients; target++)
	{
		if (!Chat_IsHuman(target) || g_Cache[target].adminRank[0] == '\0')
		{
			continue;
		}
		AdminBadge_Format(target, true, badge, sizeof(badge));
		ReplyToCommand(client, "%s %s%N", CHAT_TAG, badge, target);
		shown++;
	}
	if (shown == 0)
	{
		ReplyToCommand(client, "%s No staff with an admin rank is in game.", CHAT_TAG);
	}
	return Plugin_Handled;
}
