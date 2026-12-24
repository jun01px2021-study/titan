// Walks a TF2 bot (tf_bot) where a plugin wants it (titantf/titan#1960): TF2's own bot brain keeps aiming,
// shooting and choosing its weapon, the plugin picks where it goes. Used by the neutral robots (titan-legends).
//
// - The way: TF2's own nav mesh through its VScript NavMesh API, like titan-autoplay/nav.sp. A hidden logic_script
//   runs GetNavAreasFromBuildPath; the answer comes back in the `text` of a game event that is blocked here, so no
//   client sees it and the engine's string pool does not grow.
// - The steps: call BotWalk_Step and BotWalk_Move from OnPlayerRunCmd. They replace the walking keys of the bot's own
//   brain, which would lead it to the point, the cart or the flag.
// - The cost: one path search a tick for all bots of a plugin together, and one a second for a bot at most.
// Use: BotWalk_Init() in OnPluginStart, BotWalk_OnMapStart(), BotWalk_Cleanup() in OnPluginEnd, BotWalk_Reset(client)
// when a bot starts. BotWalk_Ready() is false on a map without a nav mesh: leave the bot to its brain there.
#if defined _titan_botwalk_included
 #endinput
#endif
#define _titan_botwalk_included

#include <sdktools>
#include <profiler>
#include <titan/common/entity>
#include <titan/common/turn>

#define BOTWALK_POINTS 32        // points kept of one way; the rest is asked for on the way
#define BOTWALK_REACHED 42.0     // this near (2D) a point counts as reached
#define BOTWALK_SPEED 450.0
#define BOTWALK_STILL 35.0       // less than this in half a second is standing still
#define BOTWALK_GIVE_UP 10       // half seconds standing still before BotWalk_Move says it is stuck
#define BOTWALK_LADDER_UP 4      // NavTraverseType: how the way enters an area
#define BOTWALK_JUMP 6
#define BOTWALK_CROUCH 16        // ours, added: the area is crouch only

static const char BOTWALK_SCRIPT[] =
	"function TBW_Send(s) { SendGlobalGameEvent(tbwEvent, { text = s }) }\n"
... "function TBW_Area(p) {\n"
... "	local a = NavMesh.GetNavArea(p + Vector(0, 0, 16), 160.0)\n"
... "	return a != null ? a : NavMesh.GetNearestNavArea(p, 700.0, false, false)\n"
... "}\n"
... "function TBW_Mid(v, lo, hi) {\n"
... "	if (hi - lo < 50) return (lo + hi) / 2\n"
... "	return v < lo + 25 ? lo + 25 : (v > hi - 25 ? hi - 25 : v)\n"
... "}\n"
... "function TBW_Portal(a, b, p) {\n"
... "	local ac = a.GetCenter(), bc = b.GetCenter()\n"
... "	local ax = a.GetSizeX() / 2, ay = a.GetSizeY() / 2, bx = b.GetSizeX() / 2, by = b.GetSizeY() / 2\n"
... "	local x0 = ac.x - ax > bc.x - bx ? ac.x - ax : bc.x - bx, x1 = ac.x + ax < bc.x + bx ? ac.x + ax : bc.x + bx\n"
... "	local y0 = ac.y - ay > bc.y - by ? ac.y - ay : bc.y - by, y1 = ac.y + ay < bc.y + by ? ac.y + ay : bc.y + by\n"
... "	local r = Vector(TBW_Mid(p.x, x0, x1), TBW_Mid(p.y, y0, y1), 0)\n"
... "	r.z = b.GetZ(r)\n"
... "	return r\n"
... "}\n"
... "function TBW_Path(id, sx, sy, sz, gx, gy, gz, team, most) {\n"
... "	local s = Vector(sx, sy, sz), g = Vector(gx, gy, gz)\n"
... "	local a = TBW_Area(s), b = TBW_Area(g)\n"
... "	if (a == null || b == null) { TBW_Send(\"tbw \" + id + \" -1 0\"); return }\n"
... "	local out = \"\", n = 0, total = 0, prev = a, pos = s\n"
... "	if (a != b) {\n"
... "		local t = {}\n"
... "		if (!NavMesh.GetNavAreasFromBuildPath(a, b, g, 0.0, team, false, t) || !(\"area0\" in t)) {\n"
... "			TBW_Send(\"tbw \" + id + \" 0 0\")\n"
... "			return\n"
... "		}\n"
... "		total = t.len()\n"
... "		for (local i = total - 1; i >= 0 && n < most; i--) {\n"
... "			local c = t[\"area\" + i], how = c.GetParentHow(), p = TBW_Portal(prev, c, pos)\n"
... "			if (how < 4) how = p.z - prev.GetZ(p) > 18 ? 6 : 0\n"
... "			if (c.HasAttributes(1)) how = how | 16\n"
... "			out += format(\" %d %d %d %d\", p.x.tointeger(), p.y.tointeger(), p.z.tointeger(), how)\n"
... "			n++\n"
... "			prev = c\n"
... "			pos = p\n"
... "		}\n"
... "	}\n"
... "	if (n < most) {\n"
... "		out += format(\" %d %d %d 0\", gx.tointeger(), gy.tointeger(), gz.tointeger())\n"
... "		n++\n"
... "	}\n"
... "	TBW_Send(\"tbw \" + id + \" \" + n + \" \" + (total + 1) + out)\n"
... "}\n"
... "function TBW_Count() {\n"
... "	local all = {}\n"
... "	NavMesh.GetAllAreas(all)\n"
... "	TBW_Send(\"tbw 0 \" + all.len() + \" 0\")\n"
... "}\n";

enum struct BotWalkWay
{
	int len;            // points in use, 0 = no way
	int at;             // the point walked to now
	bool cut;           // the way goes on after the last point
	float goal[3];      // where it leads
	float nextAsk;      // no new way before this time
	float checkAt;      // when it is measured next whether it moves
	float checkPos[3];
	int still;          // measurements in a row without moving
	float dodgeUntil;   // walks sideways until then
	float dodgeDir;
	float jumpUntil;
	float strafeAt;
	float strafeDir;
}

static BotWalkWay s_Way[MAXPLAYERS + 1];
static float s_fWayPoint[MAXPLAYERS + 1][BOTWALK_POINTS][3];
static int s_iWayHow[MAXPLAYERS + 1][BOTWALK_POINTS];
static int s_iWalkScript = INVALID_ENT_REFERENCE;
static char s_sWalkEvent[32];
static char s_sWalkReply[1200];
static int s_iWalkAskTick = -1;
static int s_iWalkAreas = -1;      // nav areas on this map, -1 = no answer yet
static float s_fWalkAreasAt;       // when to ask for them again
static Profiler s_hWalkProfiler;

/** What the path searches cost since BotWalk_ResetCost: how many, without a way, all together and the worst in ms. */
stock int g_iBotWalkAsks;
stock int g_iBotWalkFails;
stock float g_fBotWalkMs;
stock float g_fBotWalkWorst;

stock void BotWalk_Init()
{
	s_hWalkProfiler = new Profiler();
	static const char events[][] = { "hltv_message", "hltv_chat", "show_annotation" };
	for (int i = 0; i < sizeof(events); i++)
	{
		if (HookEventEx(events[i], BotWalk_OnReply, EventHookMode_Pre))
		{
			strcopy(s_sWalkEvent, sizeof(s_sWalkEvent), events[i]);
			return;
		}
	}
	LogError("bots cannot be steered: no game event to answer path searches with (#1960)");
}

stock void BotWalk_OnMapStart()
{
	s_iWalkScript = INVALID_ENT_REFERENCE;
	s_iWalkAreas = -1;
	s_fWalkAreasAt = 0.0;
	s_iWalkAskTick = -1;
	BotWalk_ResetCost();
	for (int client = 1; client <= MaxClients; client++)
	{
		BotWalk_Reset(client);
	}
}

stock void BotWalk_Cleanup()
{
	int script = EntRefToEntIndex(s_iWalkScript);
	if (script > MaxClients)
	{
		RemoveEntity(script);
	}
	s_iWalkScript = INVALID_ENT_REFERENCE;
}

stock void BotWalk_ResetCost()
{
	g_iBotWalkAsks = 0;
	g_iBotWalkFails = 0;
	g_fBotWalkMs = 0.0;
	g_fBotWalkWorst = 0.0;
}

/** The bot starts anew: no way, not stuck. */
stock void BotWalk_Reset(int client)
{
	BotWalk_Forget(client);
	s_Way[client].nextAsk = 0.0;
	s_Way[client].checkAt = GetGameTime() + 0.6;
	s_Way[client].still = 0;
	s_Way[client].dodgeUntil = 0.0;
	s_Way[client].jumpUntil = 0.0;
	s_Way[client].strafeAt = 0.0;
	s_Way[client].strafeDir = 1.0;
}

/** Another goal: a new way is asked for at the next step. */
stock void BotWalk_Forget(int client)
{
	s_Way[client].len = 0;
	s_Way[client].at = 0;
	s_Way[client].cut = false;
}

/** Our own answers: read here and never sent on. */
public Action BotWalk_OnReply(Event event, const char[] name, bool dontBroadcast)
{
	char head[5];
	event.GetString("text", head, sizeof(head));
	if (!StrEqual(head, "tbw "))
	{
		return Plugin_Continue;
	}
	event.GetString("text", s_sWalkReply, sizeof(s_sWalkReply));
	return Plugin_Handled;
}

static stock int BotWalk_Script()
{
	int script = EntRefToEntIndex(s_iWalkScript);
	if (script > MaxClients)
	{
		return script;
	}
	if (s_sWalkEvent[0] == '\0' || !Titan_CanSpawnEntity())
	{
		return -1;
	}
	script = CreateEntityByName("logic_script");
	if (!Titan_IsValidServerEnt(script))
	{
		return -1;
	}
	DispatchKeyValue(script, "targetname", "titan_botwalk");
	DispatchSpawn(script);
	char set[64];
	FormatEx(set, sizeof(set), "tbwEvent <- \"%s\"", s_sWalkEvent);
	SetVariantString(set);
	AcceptEntityInput(script, "RunScriptCode");
	SetVariantString(BOTWALK_SCRIPT);
	AcceptEntityInput(script, "RunScriptCode");
	s_iWalkScript = EntIndexToEntRef(script);
	return script;
}

/** Runs `code` now; its answer, if any, is in s_sWalkReply. */
static stock bool BotWalk_Run(const char[] code)
{
	int script = BotWalk_Script();
	s_sWalkReply[0] = '\0';
	if (script == -1)
	{
		return false;
	}
	SetVariantString(code);
	AcceptEntityInput(script, "RunScriptCode"); // runs in this frame
	return s_sWalkReply[0] != '\0';
}

/** The map has a nav mesh, so bots can be led over it. */
stock bool BotWalk_Ready()
{
	if (s_iWalkAreas < 0 && GetGameTime() >= s_fWalkAreasAt)
	{
		s_fWalkAreasAt = GetGameTime() + 5.0;
		if (BotWalk_Run("TBW_Count()"))
		{
			int at = 4, skip;
			at += StringToIntEx(s_sWalkReply[at], skip);
			StringToIntEx(s_sWalkReply[at], s_iWalkAreas);
		}
	}
	return s_iWalkAreas > 0;
}

/**
 * The bot's brain sees only `target` (0: everybody again). A Medic with a player to fight then has nobody to heal,
 * so it fights.
 */
stock void BotWalk_Focus(int client, int target)
{
	char code[192];
	if (target > 0)
	{
		FormatEx(code, sizeof(code), "local b = PlayerInstanceFromIndex(%d), t = PlayerInstanceFromIndex(%d); if (b != null && t != null && \"SetAttentionFocus\" in b) b.SetAttentionFocus(t)", client, target);
	}
	else
	{
		FormatEx(code, sizeof(code), "local b = PlayerInstanceFromIndex(%d); if (b != null && \"ClearAttentionFocus\" in b) b.ClearAttentionFocus()", client);
	}
	BotWalk_Run(code);
}

/** A new way from `from` to `goal`. False when there is none, or not in this tick. */
static stock bool BotWalk_Ask(int client, const float from[3], const float goal[3])
{
	float now = GetGameTime();
	int tick = GetGameTickCount();
	if (now < s_Way[client].nextAsk || s_iWalkAskTick == tick || !BotWalk_Ready())
	{
		return false;
	}
	s_iWalkAskTick = tick;
	s_Way[client].nextAsk = now + 1.0;
	s_Way[client].goal = goal;
	BotWalk_Forget(client);

	char code[192];
	FormatEx(code, sizeof(code), "TBW_Path(%d, %.1f, %.1f, %.1f, %.1f, %.1f, %.1f, %d, %d)", client,
		from[0], from[1], from[2], goal[0], goal[1], goal[2], GetClientTeam(client), BOTWALK_POINTS);
	s_hWalkProfiler.Start();
	bool answered = BotWalk_Run(code);
	s_hWalkProfiler.Stop();
	float ms = s_hWalkProfiler.Time * 1000.0;
	g_iBotWalkAsks++;
	g_fBotWalkMs += ms;
	g_fBotWalkWorst = ms > g_fBotWalkWorst ? ms : g_fBotWalkWorst;

	int at = 4, id, count, total;
	if (answered)
	{
		at += StringToIntEx(s_sWalkReply[at], id);
		at += StringToIntEx(s_sWalkReply[at], count);
		at += StringToIntEx(s_sWalkReply[at], total);
	}
	if (!answered || id != client || count < 1)
	{
		g_iBotWalkFails++;
		s_Way[client].nextAsk = now + 2.0;
		return false;
	}
	int n;
	for (; n < count && n < BOTWALK_POINTS; n++)
	{
		for (int k = 0; k < 4; k++)
		{
			int value;
			int used = StringToIntEx(s_sWalkReply[at], value);
			if (used < 1)
			{
				g_iBotWalkFails++;
				return false;
			}
			at += used;
			if (k < 3)
			{
				s_fWayPoint[client][n][k] = float(value);
			}
			else
			{
				s_iWayHow[client][n] = value;
			}
		}
	}
	s_Way[client].len = n;
	s_Way[client].cut = total > n;
	return true;
}

/** The next point of the way and how to enter it (BOTWALK_*). False at its end or without one. */
static stock bool BotWalk_Next(int client, const float from[3], float point[3], int &how)
{
	int len = s_Way[client].len;
	int at = s_Way[client].at;
	while (at < len)
	{
		float dx = s_fWayPoint[client][at][0] - from[0], dy = s_fWayPoint[client][at][1] - from[1];
		if (dx * dx + dy * dy > BOTWALK_REACHED * BOTWALK_REACHED || s_fWayPoint[client][at][2] - from[2] > 60.0)
		{
			break;
		}
		at++;
	}
	s_Way[client].at = at;
	if (at >= len)
	{
		if (s_Way[client].cut)
		{
			s_Way[client].nextAsk = 0.0;
		}
		BotWalk_Forget(client);
		return false;
	}
	point = s_fWayPoint[client][at];
	how = s_iWayHow[client][at];
	return true;
}

/**
 * Where to step now to come within `radius` of `goal`: along the way, or straight at it when it is near.
 * False when the bot is there, or has no way yet.
 */
stock bool BotWalk_Step(int client, const float origin[3], const float goal[3], float radius, float step[3], int &how)
{
	how = 0;
	float distance = GetVectorDistance(origin, goal);
	if (distance <= radius)
	{
		return false;
	}
	if (s_Way[client].len == 0 || GetVectorDistance(s_Way[client].goal, goal) > (distance > 1500.0 ? 400.0 : 120.0))
	{
		BotWalk_Ask(client, origin, goal);
	}
	if (BotWalk_Next(client, origin, step, how))
	{
		return true;
	}
	if (distance < 300.0)
	{
		step = goal;
		return true;
	}
	return false;
}

/**
 * Puts the step into the bot's command: `yaw` is the view the command goes out with. Standing still while it wants to
 * walk, the bot jumps, then sidesteps, then asks for another way; false once that did not help (choose another goal).
 * `strafe`: it steps from side to side, as in a fight.
 */
stock bool BotWalk_Move(int client, const float origin[3], bool walking, const float step[3], int how, bool strafe, float yaw, int &buttons, float vel[3])
{
	float now = GetGameTime();
	float move[3];
	if (walking)
	{
		MakeVectorFromPoints(origin, step, move);
		move[2] = 0.0;
		NormalizeVector(move, move);
	}
	float angle = DegToRad(yaw);
	if (strafe)
	{
		if (now >= s_Way[client].strafeAt)
		{
			s_Way[client].strafeAt = now + 0.5 + GetURandomFloat() * 0.9;
			s_Way[client].strafeDir = GetURandomFloat() < 0.5 ? -1.0 : 1.0;
		}
		float share = walking ? 0.5 : 0.8;
		move[0] += Sine(angle) * s_Way[client].strafeDir * share;
		move[1] -= Cosine(angle) * s_Way[client].strafeDir * share;
	}
	if (now < s_Way[client].dodgeUntil)
	{
		float x = move[0];
		move[0] = move[0] * 0.3 - move[1] * s_Way[client].dodgeDir;
		move[1] = move[1] * 0.3 + x * s_Way[client].dodgeDir;
	}
	NormalizeVector(move, move);
	vel[0] = (move[0] * Cosine(angle) + move[1] * Sine(angle)) * BOTWALK_SPEED;
	vel[1] = (move[0] * Sine(angle) - move[1] * Cosine(angle)) * BOTWALK_SPEED;
	vel[2] = 0.0;
	buttons &= ~(IN_FORWARD | IN_BACK | IN_MOVELEFT | IN_MOVERIGHT | IN_JUMP | IN_DUCK);
	if (vel[0] > 50.0)
	{
		buttons |= IN_FORWARD;
	}
	else if (vel[0] < -50.0)
	{
		buttons |= IN_BACK;
	}

	bool goesOn = BotWalk_Unstick(client, origin, walking, now);
	bool ground = (GetEntityFlags(client) & FL_ONGROUND) != 0;
	if (walking && ground && (how & 15) == BOTWALK_JUMP && step[2] - origin[2] > 18.0)
	{
		float dx = step[0] - origin[0], dy = step[1] - origin[1];
		if (dx * dx + dy * dy < 90.0 * 90.0)
		{
			s_Way[client].jumpUntil = now + 0.05;
		}
	}
	if (now < s_Way[client].jumpUntil && ground)
	{
		buttons |= IN_JUMP;
	}
	if ((how & BOTWALK_CROUCH) != 0 || (!ground && s_Way[client].jumpUntil > 0.0 && now < s_Way[client].jumpUntil + 0.5))
	{
		buttons |= IN_DUCK; // crouch areas, and the legs up in a jump
	}
	return goesOn;
}

/** False when the bot has stood still for BOTWALK_GIVE_UP measurements although it wants to walk. */
static stock bool BotWalk_Unstick(int client, const float origin[3], bool walking, float now)
{
	if (now < s_Way[client].checkAt)
	{
		return true;
	}
	bool still = walking && GetVectorDistance(origin, s_Way[client].checkPos) < BOTWALK_STILL;
	s_Way[client].checkAt = now + 0.5;
	s_Way[client].checkPos = origin;
	if (!still)
	{
		s_Way[client].still = 0;
		return true;
	}
	s_Way[client].still++;
	s_Way[client].jumpUntil = now + 0.1;
	if (s_Way[client].still >= 2)
	{
		s_Way[client].dodgeUntil = now + 0.4;
		s_Way[client].dodgeDir = GetURandomFloat() < 0.5 ? -1.0 : 1.0;
	}
	if (s_Way[client].still == 4)
	{
		BotWalk_Forget(client);
		s_Way[client].nextAsk = 0.0;
	}
	if (s_Way[client].still < BOTWALK_GIVE_UP)
	{
		return true;
	}
	s_Way[client].still = 0;
	BotWalk_Forget(client);
	return false;
}
