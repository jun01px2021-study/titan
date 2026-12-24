// titan-cosmetics: body colour (legacy titan/misc/body.sp, §16 row 1).
// `!bodycolor <r> <g> <b>` saves `cosmetics.set {kind:"bodyColor"}`; the colour
// is applied on the next resupply or spawn (Skin_OnInventory). The legacy
// Steam-group gate was always open and is not ported.

void Body_Init()
{
	static const char aliases[][] = { "sm_colorme", "sm_bodyc", "sm_colorb", "sm_bodycolor", "sm_colorbody" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_BodyColor, "Set your body colour: <red 0-255> <green 0-255> <blue 0-255>");
	}
}

/** The three numbers after the command ("255 0 0" or "255, 0, 0"); false when they are not there or not 0 to 255. */
static bool Body_ReadColor(int color[3])
{
	char text[64], part[8];
	GetCmdArgString(text, sizeof(text));
	StripQuotes(text);
	ReplaceString(text, sizeof(text), ",", " ");
	TrimString(text);
	int at = 0;
	for (int i = 0; i < sizeof(color); i++)
	{
		int next = at == -1 ? -1 : BreakString(text[at], part, sizeof(part));
		if (at == -1 || part[0] == '\0' || StringToIntEx(part, color[i]) != strlen(part) || color[i] < 0 || color[i] > 255)
		{
			return false;
		}
		at = next == -1 ? -1 : at + next;
	}
	return true;
}

public Action Command_BodyColor(int client, int args)
{
	if (!Cosmetics_IsHuman(client))
	{
		return Plugin_Handled;
	}
	int color[3];
	if (!Body_ReadColor(color))
	{
		Cosmetics_Reply(client, "Type red, green and blue, each from 0 to 255. For example !bodycolor 255 0 0 for red.");
		return Plugin_Handled;
	}
	int r = color[0];
	int g = color[1];
	int b = color[2];
	JSONObject payload = new JSONObject();
	payload.SetString("kind", "bodyColor");
	payload.SetInt("r", r);
	payload.SetInt("g", g);
	payload.SetInt("b", b);
	JSONObject patch = new JSONObject();
	patch.SetInt("r", r);
	patch.SetInt("g", g);
	patch.SetInt("b", b);
	bool ok = Cosmetics_Emit(client, payload, "cosmetics.bodyColor", patch);
	delete payload;
	delete patch;
	if (!ok)
	{
		Cosmetics_Reply(client, "Your body color could not be saved right now.");
		return Plugin_Handled;
	}
	g_Cos[client].bodyR = r;
	g_Cos[client].bodyG = g;
	g_Cos[client].bodyB = b;
	Cosmetics_Reply(client, "Your body color has been updated. The changes will apply when you touch the resupply locker or on your next spawn.");
	return Plugin_Handled;
}
