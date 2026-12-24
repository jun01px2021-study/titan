// titan-plus: the colour commands (!tcolor, !pcolor, !hudcolor, !ctc) read a
// colour in one way: RRGGBB with or without "#" (color_pure.sp), and "reset"
// for the default. Nothing typed changes nothing: it says the colour of now
// and how to set one. The !plus menu (menu.sp) asks for the same colours.

enum
{
	PlusColor_Tag = 0,
	PlusColor_Prefix,
	PlusColor_Hud, // also RRGGBBAA (#106)
	PlusColor_Trail
}

/** The command of each colour, for the examples. */
char g_sPlusColorCommands[][] = { "!tcolor", "!pcolor", "!hudcolor", "!ctc" };
static const char s_sColorNames[][] = { "chat tag", "chat prefix", "target HUD", "trail" };

/** `!hudcolor <hex or reset>` and the others. */
void Color_Command(int client, int color)
{
	if (!Plus_Require(client))
	{
		return;
	}
	char typed[32], hex[PLUS_HUD_MAX];
	GetCmdArgString(typed, sizeof(typed));
	StripQuotes(typed);
	TrimString(typed);
	if (typed[0] == '\0')
	{
		Color_Current(client, color, hex, sizeof(hex));
		Plus_Reply(client, "Your %s colour is %s. Type %s FF69B4 to change it, or %s reset for the default.",
			s_sColorNames[color], hex[0] != '\0' ? hex : "the default", g_sPlusColorCommands[color], g_sPlusColorCommands[color]);
		return;
	}
	if (!Color_Read(typed, hex, sizeof(hex), color == PlusColor_Hud))
	{
		Plus_Reply(client, color == PlusColor_Hud ? "That is not a hex colour. Type 6 digits, for example %s FF69B4, or 8 to set the opacity too."
			: "That is not a hex colour. Type 6 digits, for example %s FF69B4.", g_sPlusColorCommands[color]);
		return;
	}
	Color_Set(client, color, hex);
}

static void Color_Current(int client, int color, char[] hex, int maxlen)
{
	switch (color)
	{
		case PlusColor_Tag: strcopy(hex, maxlen, g_Plus[client].tagColor);
		case PlusColor_Prefix: strcopy(hex, maxlen, g_Plus[client].prefixColor);
		case PlusColor_Hud: strcopy(hex, maxlen, g_Plus[client].hudColor);
		case PlusColor_Trail: strcopy(hex, maxlen, g_Plus[client].trailColor);
	}
}

/** `hex` is from Color_Read: "" is the default colour. */
void Color_Set(int client, int color, const char[] hex)
{
	switch (color)
	{
		case PlusColor_Tag: Tag_SetColor(client, hex);
		case PlusColor_Prefix: Tag_SetPrefixColor(client, hex);
		case PlusColor_Hud: HudColor_Set(client, hex);
		case PlusColor_Trail: Trail_SetColor(client, hex);
	}
}
