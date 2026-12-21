// Robot path spots for include/titan/spots.inc (titantf/titan#1272) and the
// finder's spawn room self check (titantf/titan#1265).
//
// A robot path area is a nav area robots can walk from and players can reach:
// not blocked, no spawn room or spawn exit, not damaging or underwater, at
// least 40 units a side, reachable by RED and by BLU from their spawns (each
// when the map's nav has that team's reachability) and, on an MvM map whose nav
// has bomb distances, on the way to the bomb hatch. Ledges, roofs and places
// behind fences that only one side gets to are not path areas.
//   TitanSpots_PathAt(pos, verdict)       where a robot stands: ok, room, off, offpath, nonav
//   TitanSpots_PathNear(pos, radius, out) the nearest path area centres, nearest first
//   TitanSpots_BotStuck(client, seconds)  the bot's own locomotion says it is stuck
//   TitanSpots_SelfCheck()                one log line: points sampled in each
//                                         func_respawnroom that TitanSpots_PointOk refused
#if defined _titan_spots_path_included
 #endinput
#endif
#define _titan_spots_path_included

#define TITAN_SPOTS_PATH_MAX 8      // path spots per call
#define TITAN_SPOTS_SELFCHECK_ROOM 5 // points sampled in each spawn room

// Runs on the finder's script entity after TITAN_SPOTS_SCRIPT. Bomb distance
// (CTFNavArea.GetTravelDistanceToBombTarget) is read in a try: -1 off MvM.
stock const char TITAN_SPOTS_PATH_SCRIPT[] =
	"tspBad <- 1 | 2 | 4 | 8 | 2048 | 4096 | 33554432\n"
... "tsPath <- null\n"
... "function TitanSpots_Bomb(a) {\n"
... "	try { local d = a.GetTravelDistanceToBombTarget(); return d < 1000000 ? d : -1 } catch (e) { return -1 }\n"
... "}\n"
... "function TitanSpots_PathBuild() {\n"
... "	local all = {}, red = false, blu = false, bomb = false\n"
... "	NavMesh.GetAllAreas(all)\n"
... "	foreach (k, a in all) {\n"
... "		red = red || a.IsReachableByTeam(2)\n"
... "		blu = blu || a.IsReachableByTeam(3)\n"
... "		bomb = bomb || TitanSpots_Bomb(a) > 0\n"
... "	}\n"
... "	return { red = red, blu = blu, bomb = bomb, n = all.len() }\n"
... "}\n"
... "function TitanSpots_PathArea(a, strict) {\n"
... "	if (a.HasAttributeTF(strict ? tspBad : 7) || a.IsDamaging() || a.IsUnderwater())\n"
... "		return false\n"
... "	if (strict && (a.GetSizeX() < 40 || a.GetSizeY() < 40 || a.IsBlocked(-2, false)))\n"
... "		return false\n"
... "	if ((tsPath.red && !a.IsReachableByTeam(2)) || (tsPath.blu && !a.IsReachableByTeam(3)))\n"
... "		return false\n"
... "	return !tsPath.bomb || TitanSpots_Bomb(a) > 0\n"
... "}\n"
... "function TitanSpots_PathAt(x, y, z) {\n"
... "	if (tsPath == null)\n"
... "		tsPath = TitanSpots_PathBuild()\n"
... "	local p = Vector(x, y, z), r = \"ok\"\n"
... "	local a = NavMesh.GetNavArea(p, 96.0)\n"
... "	if (a == null)\n"
... "		a = NavMesh.GetNearestNavArea(p, 128.0, false, true)\n"
... "	if (tsPath.n == 0)\n"
... "		r = \"nonav\"\n"
... "	else if (a == null)\n"
... "		r = \"off\"\n"
... "	else if (a.HasAttributeTF(2 | 4))\n"
... "		r = \"room\"\n"
... "	else if (!TitanSpots_PathArea(a, false))\n"
... "		r = \"offpath\"\n"
... "	self.KeyValueFromString(\"targetname\", \"tspa \" + r)\n"
... "}\n"
... "function TitanSpots_PathNear(x, y, z, r, n) {\n"
... "	if (tsPath == null)\n"
... "		tsPath = TitanSpots_PathBuild()\n"
... "	local p = Vector(x, y, z), near = {}, list = [], s = \"\"\n"
... "	NavMesh.GetNavAreasInRadius(p, r, near)\n"
... "	foreach (k, a in near) {\n"
... "		if (TitanSpots_PathArea(a, true)) {\n"
... "			local c = a.GetCenter()\n"
... "			list.append([(c - p).Length(), c])\n"
... "		}\n"
... "	}\n"
... "	list.sort(function(u, v) { return u[0] < v[0] ? -1 : (u[0] > v[0] ? 1 : 0) })\n"
... "	for (local i = 0; i < list.len() && i < n; i++)\n"
... "		s += format(\";%.0f %.0f %.0f\", list[i][1].x, list[i][1].y, list[i][1].z)\n"
... "	self.KeyValueFromString(\"targetname\", format(\"tsp %d %d\", near.len(), list.len()) + s)\n"
... "}\n"
... "function TitanSpots_BotStuck(i) {\n"
... "	local r = \"tsb 0 0\"\n"
... "	try {\n"
... "		local l = EntIndexToHScript(i).GetLocomotionInterface()\n"
... "		if (l.IsStuck())\n"
... "			r = format(\"tsb 1 %.0f\", l.GetStuckDuration())\n"
... "	} catch (e) {}\n"
... "	self.KeyValueFromString(\"targetname\", r)\n"
... "}\n";

stock int g_iTitanSpotsPathScript = INVALID_ENT_REFERENCE; // the script entity the path functions were loaded on

/** The finder's script entity with the path functions loaded too; -1 when it cannot be made. */
stock int TitanSpots_PathScript()
{
	int ent = TitanSpots_Script();
	if (ent == -1)
	{
		return -1;
	}
	if (g_iTitanSpotsPathScript != g_iTitanSpotsScript)
	{
		SetVariantString(TITAN_SPOTS_PATH_SCRIPT);
		AcceptEntityInput(ent, "RunScriptCode");
		g_iTitanSpotsPathScript = g_iTitanSpotsScript;
	}
	return ent;
}

/** Runs `cmd` on the path script now and reads its answer; false when there is none. */
stock bool TitanSpots_PathAsk(const char[] cmd, char[] reply, int maxlen)
{
	int ent = TitanSpots_PathScript();
	if (ent == -1)
	{
		reply[0] = '\0';
		return false;
	}
	DispatchKeyValue(ent, "targetname", "");
	SetVariantString(cmd);
	AcceptEntityInput(ent, "RunScriptCode"); // runs now, in this frame
	GetEntPropString(ent, Prop_Data, "m_iName", reply, maxlen);
	return reply[0] != '\0';
}

/**
 * Where a robot stands at `pos`: "ok" (a path area), "room" (a spawn room area),
 * "off" (no nav area near), "offpath" (a nav area robots or players cannot get
 * to or from, or off the bomb's way) or "nonav" (no nav mesh, or VScript did not answer).
 */
stock void TitanSpots_PathAt(const float pos[3], char[] verdict, int maxlen)
{
	char cmd[96], reply[32];
	FormatEx(cmd, sizeof(cmd), "TitanSpots_PathAt(%.0f, %.0f, %.0f)", pos[0], pos[1], pos[2]);
	if (!TitanSpots_PathAsk(cmd, reply, sizeof(reply)) || StrContains(reply, "tspa ") != 0)
	{
		strcopy(verdict, maxlen, "nonav");
		return;
	}
	strcopy(verdict, maxlen, reply[5]);
}

/** `pos` is a robot path spot, or the map cannot tell (no nav mesh, no VScript). */
stock bool TitanSpots_PathOk(const float pos[3])
{
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	return StrEqual(verdict, "ok") || StrEqual(verdict, "nonav");
}

/** Up to `max` (TITAN_SPOTS_PATH_MAX) path area centres within `radius` of `pos`, nearest first. */
stock int TitanSpots_PathNear(const float pos[3], float radius, float out[][3], int max)
{
	int want = max > TITAN_SPOTS_PATH_MAX ? TITAN_SPOTS_PATH_MAX : max;
	char cmd[128], reply[512];
	FormatEx(cmd, sizeof(cmd), "TitanSpots_PathNear(%.0f, %.0f, %.0f, %.0f, %d)", pos[0], pos[1], pos[2], radius, want);
	if (!TitanSpots_PathAsk(cmd, reply, sizeof(reply)))
	{
		return 0;
	}
	char parts[TITAN_SPOTS_PATH_MAX + 1][40];
	int count = ExplodeString(reply, ";", parts, sizeof(parts), sizeof(parts[]));
	if (count < 1 || StrContains(parts[0], "tsp ") != 0)
	{
		return 0;
	}
	int n = 0;
	char xyz[3][14];
	for (int i = 1; i < count && n < want; i++)
	{
		if (ExplodeString(parts[i], " ", xyz, sizeof(xyz), sizeof(xyz[])) != 3)
		{
			continue;
		}
		out[n][0] = StringToFloat(xyz[0]);
		out[n][1] = StringToFloat(xyz[1]);
		out[n][2] = StringToFloat(xyz[2]);
		n++;
	}
	return n;
}

/** A bot (TFBot) whose locomotion reports it stuck (no way forward), for `seconds` so far. */
stock bool TitanSpots_BotStuck(int client, float &seconds)
{
	char cmd[48], reply[32], bits[3][12];
	seconds = 0.0;
	FormatEx(cmd, sizeof(cmd), "TitanSpots_BotStuck(%d)", client);
	if (!TitanSpots_PathAsk(cmd, reply, sizeof(reply))
		|| ExplodeString(reply, " ", bits, sizeof(bits), sizeof(bits[])) != 3 || !StrEqual(bits[0], "tsb"))
	{
		return false;
	}
	seconds = StringToFloat(bits[2]);
	return StrEqual(bits[1], "1");
}

/**
 * Proof of #1265 at map start: TITAN_SPOTS_SELFCHECK_ROOM points inside each
 * func_respawnroom (its centre and four points halfway to its corners, at its
 * middle height) go through TitanSpots_PointOk; one log line says how many it
 * refused. Every point should be refused.
 */
stock void TitanSpots_SelfCheck()
{
	static const float offsets[TITAN_SPOTS_SELFCHECK_ROOM][2] = { { 0.0, 0.0 }, { 0.25, 0.25 }, { -0.25, 0.25 }, { 0.25, -0.25 }, { -0.25, -0.25 } };
	TitanSpots_ReadMap();
	int refused = 0, sampled = 0;
	char reason[64], map[64];
	for (int i = 0; i < g_iTitanSpotsTriggerCount[TITAN_SPOTS_ROOMS]; i++)
	{
		int room = g_iTitanSpotsTriggers[TITAN_SPOTS_ROOMS][i];
		if (!IsValidEntity(room) || !HasEntProp(room, Prop_Send, "m_vecMins"))
		{
			continue;
		}
		float center[3], mins[3], maxs[3];
		TitanSpots_EntCenter(room, center);
		GetEntPropVector(room, Prop_Send, "m_vecMins", mins);
		GetEntPropVector(room, Prop_Send, "m_vecMaxs", maxs);
		for (int k = 0; k < TITAN_SPOTS_SELFCHECK_ROOM; k++)
		{
			float point[3];
			point = center;
			point[0] += offsets[k][0] * (maxs[0] - mins[0]);
			point[1] += offsets[k][1] * (maxs[1] - mins[1]);
			sampled++;
			if (!TitanSpots_PointOk(point, "selfcheck", reason, sizeof(reason), false))
			{
				refused++;
			}
		}
	}
	GetCurrentMap(map, sizeof(map));
	LogMessage("spots selfcheck map=%s spawnroom refused %d/%d (#1265)", map, refused, sampled);
}
