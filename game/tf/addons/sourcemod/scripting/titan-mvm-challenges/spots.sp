// Markers for the hidden things of a challenge: `spot` is a '|' list of
// "x y z what to do there". A living RED player who comes close sees the text at
// that place, through walls, while the challenge can still be done. The n-th spot
// belongs to the n-th `need` and goes away once that one is done; a spot after
// the last `need` shows when all of them are.

#define SPOT_ID 90200          // annotation ids of this plugin
#define SPOT_MAX 16
#define SPOT_NEAR 600.0        // how close: sideways
#define SPOT_TALL 1200.0       // how close: up or down (a roof)
#define SPOT_TICK 1.0
#define SPOT_SHOW 8.0          // seconds a marker stays before it is sent again

enum struct Spot
{
	int challenge;             // index in g_Challenges
	int step;                  // n-th spot of that challenge
	float at[3];
	char text[64];
}

ArrayList g_Spots;
float g_fSpotNext[SPOT_MAX][MAXPLAYERS + 1];   // when the marker is sent again; 0 = not shown

void Spots_Clear()
{
	g_Spots.Clear();
	for (int i = 0; i < SPOT_MAX; i++)
	{
		for (int client = 0; client <= MAXPLAYERS; client++)
		{
			g_fSpotNext[i][client] = 0.0;
		}
	}
}

void Spots_Config(KeyValues kv, int challenge, const char[] id)
{
	char list[MVMC_LIST], parts[4][112], fields[4][64];
	kv.GetString("spot", list, sizeof(list));
	if (list[0] == '\0')
	{
		return;
	}
	int n = ExplodeString(list, "|", parts, sizeof(parts), sizeof(parts[]));
	Spot s;
	s.challenge = challenge;
	for (int i = 0; i < n; i++)
	{
		TrimString(parts[i]);
		// The fourth field keeps the rest of the line: the text.
		if (ExplodeString(parts[i], " ", fields, sizeof(fields), sizeof(fields[]), true) != 4 || g_Spots.Length >= SPOT_MAX)
		{
			LogError("Spot %d of %s on %s is not \"x y z text\"", i + 1, id, g_sMap);
			continue;
		}
		s.step = i;
		for (int axis = 0; axis < 3; axis++)
		{
			s.at[axis] = StringToFloat(fields[axis]);
		}
		strcopy(s.text, sizeof(s.text), fields[3]);
		g_Spots.PushArray(s);
	}
}

void Spots_OnConfigLoaded()
{
	if (g_Spots.Length > 0)
	{
		CreateTimer(SPOT_TICK, Spots_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

void Spots_OnClientDisconnect(int client)
{
	for (int i = 0; i < SPOT_MAX; i++)
	{
		g_fSpotNext[i][client] = 0.0;
	}
}

Action Spots_Tick(Handle timer)
{
	if (g_Spots.Length == 0)
	{
		return Plugin_Stop;
	}
	Spot s;
	float now = GetGameTime();
	for (int i = 0; i < g_Spots.Length; i++)
	{
		g_Spots.GetArray(i, s);
		bool open = Spots_IsOpen(s);
		for (int client = 1; client <= MaxClients; client++)
		{
			if (!open || !Spots_IsNear(client, s.at))
			{
				if (g_fSpotNext[i][client] > now)
				{
					Spots_Hide(i, client);
				}
				g_fSpotNext[i][client] = 0.0;
			}
			else if (g_fSpotNext[i][client] <= now)
			{
				Spots_Show(i, s, client);
				g_fSpotNext[i][client] = now + SPOT_SHOW;
			}
		}
	}
	return Plugin_Continue;
}

bool Spots_IsOpen(Spot s)
{
	Challenge c;
	g_Challenges.GetArray(s.challenge, c);
	if (c.done || c.failed || !c.armed)
	{
		return false;
	}
	int needs = Sig_ListCount(c.need);
	if (s.step < needs)
	{
		return (c.needSeen & (1 << s.step)) == 0;
	}
	int all = (1 << needs) - 1;
	return (c.needSeen & all) == all;
}

bool Spots_IsNear(int client, const float at[3])
{
	if (!Mvmc_IsRedHuman(client) || !IsPlayerAlive(client))
	{
		return false;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	float x = pos[0] - at[0];
	float y = pos[1] - at[1];
	return x * x + y * y <= SPOT_NEAR * SPOT_NEAR && FloatAbs(pos[2] - at[2]) <= SPOT_TALL;
}

void Spots_Show(int spot, Spot s, int client)
{
	Event event = CreateEvent("show_annotation", true);
	if (event == null)
	{
		return;
	}
	event.SetFloat("worldPosX", s.at[0]);
	event.SetFloat("worldPosY", s.at[1]);
	event.SetFloat("worldPosZ", s.at[2]);
	event.SetInt("id", SPOT_ID + spot);
	event.SetFloat("lifetime", SPOT_SHOW + SPOT_TICK);
	event.SetInt("visibilityBitfield", -1); // sent to this player only
	event.SetBool("show_distance", true);
	event.SetBool("show_effect", false);
	event.SetString("text", s.text);
	event.SetString("play_sound", "misc/null.wav");
	event.FireToClient(client);
	event.Cancel();
}

void Spots_Hide(int spot, int client)
{
	if (!IsClientInGame(client) || IsFakeClient(client))
	{
		return;
	}
	Event event = CreateEvent("hide_annotation", true);
	if (event == null)
	{
		return;
	}
	event.SetInt("id", SPOT_ID + spot);
	event.FireToClient(client);
	event.Cancel();
}
