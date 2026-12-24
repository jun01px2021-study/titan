// titan-plus: Titan+ target HUD colour (legacy titan/hud.sp
// Command_TargetHudColor, §16 rows 211–212). Stored as
// `gameSettings.targetHudColor` through `plus.set {field:"hudColor"}`;
// titan-hud reads `plus.targetHudColor` to draw the level and target HUDs.
// RRGGBB is opaque; RRGGBBAA also sets the target HUD's opacity (#106).

void HudColor_Init()
{
	RegConsoleCmd("sm_th", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
	RegConsoleCmd("sm_targethud", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
	RegConsoleCmd("sm_hudcolor", Command_TargetHudColor, "Set your Titan+ target HUD colour: sm_hudcolor <hex or reset>");
}

public Action Command_TargetHudColor(int client, int args)
{
	Color_Command(client, PlusColor_Hud);
	return Plugin_Handled;
}

/** `hex` is checked by the caller (Color_Read); "" is the default colour. */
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
