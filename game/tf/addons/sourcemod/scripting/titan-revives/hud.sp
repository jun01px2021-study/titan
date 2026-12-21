// The revive progress line and TF2's revive prompt. TF2 shows a revive's
// progress only to a Medic who aims a medigun at the marker, so a teammate
// who stands on it would see nothing. Every tick each helper gets
//   Reviving Scout  [#####-----] 52%
//   Reviving Scout with 1 other merc  [#####-----] 52%
// and the dead player, whose TF2 revive screen names nobody,
//   Heavy is reviving you  52%
//   Heavy and 2 more are reviving you  52%
// Helpers get it lower centre, under TF2's hint box. The dead player gets it
// just above TF2's revive panel (resource/ui/revivedialog.res: ypos 285 of 480,
// 70 tall, its health meter reaching 372, so 0.59 to 0.78 of the screen), which
// covered the old 0.82 line (#1297). The hold is a little over one tick, and
// the line is cleared on the tick a helper steps away (Hud_End).

#define REVIVE_HUD_X -1.0
#define REVIVE_HUD_Y 0.82
#define REVIVE_HUD_OWNER_Y 0.55
#define REVIVE_HUD_HOLD 0.5
#define REVIVE_HUD_CELLS 10

Handle g_hReviveHud = null;
/** Who has the line up, and who got it this tick. */
bool g_bHudOn[MAXPLAYERS + 1];
bool g_bHudSeen[MAXPLAYERS + 1];

/** Whole percent, rounded down so it reads 100 only when full. */
int Hud_Percent(int health, int maxHealth)
{
	if (maxHealth <= 0 || health <= 0)
	{
		return 0;
	}
	if (health >= maxHealth)
	{
		return 100;
	}
	int percent = health * 100 / maxHealth;
	return percent > 99 ? 99 : percent;
}

/** "[#####-----]": one cell for every whole 10%, plain ASCII for every HUD font. */
static void Hud_Bar(int percent, char[] buffer, int maxlen)
{
	int filled = percent / (100 / REVIVE_HUD_CELLS);
	if (filled < 0)
	{
		filled = 0;
	}
	if (filled > REVIVE_HUD_CELLS)
	{
		filled = REVIVE_HUD_CELLS;
	}
	int length = 0;
	buffer[length++] = '[';
	for (int cell = 0; cell < REVIVE_HUD_CELLS && length < maxlen - 2; cell++)
	{
		buffer[length++] = cell < filled ? '#' : '-';
	}
	buffer[length++] = ']';
	buffer[length] = '\0';
}

void Hud_Begin()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bHudSeen[client] = false;
	}
}

/** Clears the line of everyone who had it last tick and not this one. */
void Hud_End()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!g_bHudOn[client] || g_bHudSeen[client])
		{
			continue;
		}
		g_bHudOn[client] = false;
		if (g_hReviveHud != null && Revives_IsHuman(client))
		{
			ClearSyncHud(client, g_hReviveHud);
		}
	}
}

static void Hud_Line(int client, const char[] line, float y = REVIVE_HUD_Y)
{
	if (!Revives_IsHuman(client))
	{
		return;
	}
	if (g_hReviveHud == null)
	{
		g_hReviveHud = CreateHudSynchronizer();
	}
	SetHudTextParams(REVIVE_HUD_X, y, REVIVE_HUD_HOLD, 140, 210, 255, 255, 0, 0.0, 0.0, 0.0);
	ShowSyncHudText(client, g_hReviveHud, "%s", line);
	g_bHudOn[client] = true;
	g_bHudSeen[client] = true;
}

/** Shows a revive's progress to its helpers and to the dead player. */
void Hud_Show(int owner, const int[] helpers, int helperCount, int health, int maxHealth)
{
	if (helperCount < 1)
	{
		return;
	}
	int percent = Hud_Percent(health, maxHealth);
	char bar[REVIVE_HUD_CELLS + 3];
	Hud_Bar(percent, bar, sizeof(bar));
	char name[MAX_NAME_LENGTH];
	char line[192];
	GetClientName(owner, name, sizeof(name));
	int others = helperCount - 1;
	if (others == 1)
	{
		FormatEx(line, sizeof(line), "Reviving %s with 1 other merc  %s %d%%", name, bar, percent);
	}
	else if (others > 1)
	{
		FormatEx(line, sizeof(line), "Reviving %s with %d other mercs  %s %d%%", name, others, bar, percent);
	}
	else
	{
		FormatEx(line, sizeof(line), "Reviving %s  %s %d%%", name, bar, percent);
	}
	for (int index = 0; index < helperCount; index++)
	{
		Hud_Line(helpers[index], line);
	}
	GetClientName(helpers[0], name, sizeof(name));
	if (others > 0)
	{
		FormatEx(line, sizeof(line), "%s and %d more are reviving you  %d%%", name, others, percent);
	}
	else
	{
		FormatEx(line, sizeof(line), "%s is reviving you  %d%%", name, percent);
	}
	Hud_Line(owner, line, REVIVE_HUD_OWNER_Y);
}

/** TF2's "a teammate is reviving you" prompt, once per revive (Valve sends it for the dead player). */
void Prompt_Start(int owner, int marker)
{
	if (owner < 1 || owner > MaxClients || g_bPrompted[owner])
	{
		return;
	}
	Event notify = CreateEvent("revive_player_notify", true);
	if (notify != null)
	{
		notify.SetInt("entindex", owner);
		notify.SetInt("marker_entindex", marker);
		notify.Fire();
	}
	g_bPrompted[owner] = true;
}

/** Closes the prompt: every helper stepped away, or revives turned off. */
void Prompt_Stop(int owner)
{
	if (owner < 1 || owner > MaxClients || !g_bPrompted[owner])
	{
		return;
	}
	g_bPrompted[owner] = false;
	if (!IsClientInGame(owner))
	{
		return;
	}
	Event stopped = CreateEvent("revive_player_stopped", true);
	if (stopped != null)
	{
		stopped.SetInt("entindex", owner);
		stopped.Fire();
	}
}
