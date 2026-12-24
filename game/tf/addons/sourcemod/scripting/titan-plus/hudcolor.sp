// titan-plus: Titan+ target HUD colour (legacy titan/hud.sp
// Command_TargetHudColor, §16 rows 211–212). Stored as
// `gameSettings.targetHudColor` through `plus.set {field:"hudColor"}`;
// titan-hud reads `plus.targetHudColor` to draw the level and target HUDs.
// RRGGBB is opaque; RRGGBBAA also sets the target HUD's opacity (#106).

void HudColor_Init()
{
	RegConsoleCmd("sm_th", Command_TargetHudColor, "Set your Titan+ target HUD colour (hex)");
	RegConsoleCmd("sm_targethud", Command_TargetHudColor, "Set your Titan+ target HUD colour (hex)");
	RegConsoleCmd("sm_hudcolor", Command_TargetHudColor, "Set your Titan+ target HUD colour (hex)");
}

/** A legacy colour (`Plus_IsHex`: up to 6 digits, "" resets) or 8 digits RRGGBBAA. */
bool HudColor_IsValid(const char[] hex)
{
	if (strlen(hex) != 8)
	{
		return Plus_IsHex(hex);
	}
	char rgb[8];
	strcopy(rgb, 7, hex);
	return Plus_IsHex(rgb) && Plus_IsHex(hex[6]);
}

public Action Command_TargetHudColor(int client, int args)
{
	if (!Plus_Require(client))
	{
		return Plugin_Handled;
	}
	char hex[PLUS_HUD_MAX];
	GetCmdArgString(hex, sizeof(hex));
	TrimString(hex);
	if (!HudColor_IsValid(hex))
	{
		Plus_Reply(client, "The hex value you have provided is invalid. Use RRGGBB, or RRGGBBAA to set the opacity.");
		return Plugin_Handled;
	}
	HudColor_Set(client, hex);
	return Plugin_Handled;
}

/** `hex` is checked by the caller (HudColor_IsValid). */
void HudColor_Set(int client, const char[] hex)
{
	if (!Plus_SetString(client, "hudColor", hex, "targetHudColor"))
	{
		Plus_Reply(client, "Your target hud color could not be saved right now.");
		return;
	}
	strcopy(g_Plus[client].hudColor, sizeof(PlusState::hudColor), hex);
	Plus_Reply(client, "Your target hud color has been updated.");
}
