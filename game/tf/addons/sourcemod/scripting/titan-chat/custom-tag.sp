// titan-chat: the Titan+ custom title in front of the name (`!tag`, or the
// website's Titan+ settings). Next to the title for both teams a player may
// have one, and a colour, for RED and for BLU (#369). What a team has not set
// is the shared one, title and colour each on its own.

/** The team titles show with Titan+ only, and stay stored without it. */
void CustomTag_Load(int client, ChatCache c)
{
	CustomTag_Read(client, "customTitle", c.customTag, sizeof(c.customTag), c.customTagColor, sizeof(c.customTagColor));
	if (!TitanSettings_MayUse(client, TitanAccess_Plus))
	{
		return;
	}
	CustomTag_Read(client, "customTitleRed", c.customTagRed, sizeof(c.customTagRed), c.customTagRedColor,
		sizeof(c.customTagRedColor));
	CustomTag_Read(client, "customTitleBlu", c.customTagBlu, sizeof(c.customTagBlu), c.customTagBluColor,
		sizeof(c.customTagBluColor));
}

/** `plus.<key>` and `plus.<key>Color`; "" for what is not set. */
static void CustomTag_Read(int client, const char[] key, char[] tag, int tagLen, char[] color, int colorLen)
{
	char path[48], hex[16];
	Format(path, sizeof(path), "plus.%s", key);
	if (TitanAPI_GetString(client, path, tag, tagLen))
	{
		Titan_CleanNameText(tag);
	}
	else
	{
		tag[0] = '\0';
	}
	color[0] = '\0';
	Format(path, sizeof(path), "plus.%sColor", key);
	if (TitanAPI_GetString(client, path, hex, sizeof(hex)) && (strlen(hex) == 6 || strlen(hex) == 8)
		&& Titan_IsValidHex(hex))
	{
		strcopy(color, colorLen, hex);
	}
}

/**
 * The title of the team the player is on now. Every role icon (staff star,
 * Titan+ heart, Contributor diamond) comes from the API (adminbadge.sp, #1241,
 * #1342), no longer from admin flags, so a player's hide settings (#1242) hold
 * on every server. `rainbow` puts it between the marks of rainbow-pure.sp.
 */
void CustomTag_Format(int client, char[] out, int maxlen, bool rainbow = false)
{
	char tag[64], color[16];
	switch (GetClientTeam(client))
	{
		case 2:
		{
			strcopy(tag, sizeof(tag), g_Cache[client].customTagRed);
			strcopy(color, sizeof(color), g_Cache[client].customTagRedColor);
		}
		case 3:
		{
			strcopy(tag, sizeof(tag), g_Cache[client].customTagBlu);
			strcopy(color, sizeof(color), g_Cache[client].customTagBluColor);
		}
	}
	if (tag[0] == '\0')
	{
		strcopy(tag, sizeof(tag), g_Cache[client].customTag);
	}
	if (color[0] == '\0')
	{
		strcopy(color, sizeof(color), g_Cache[client].customTagColor);
	}
	out[0] = '\0';
	if (tag[0] == '\0')
	{
		return;
	}
	if (color[0] == '\0')
	{
		FormatEx(out, maxlen, "%s%s", C_WHITE, tag);
	}
	else
	{
		FormatEx(out, maxlen, "%s%s%s", strlen(color) == 6 ? "\x07" : "\x08", color, tag);
	}
	if (rainbow)
	{
		Format(out, maxlen, "%s%s%s", RAINBOW_OPEN_TEXT, out, RAINBOW_CLOSE_TEXT);
	}
	StrCat(out, maxlen, " ");
}
