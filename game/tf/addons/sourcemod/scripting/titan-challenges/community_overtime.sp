// titan-challenges: Overtime of the weekly community goal (#1970). Once the goal
// is met, the week goes on: every point after `from` fills the next stage. The
// stages and what each gives come from the bootstrap (`community.week.overtime`),
// a player's own Overtime points from the `community` section. The site pays.
//
// sm_community_overtime (console, sent by the site when Overtime starts) plays
// TF2's own announcer line for everyone. The chat lines come from the site.

#define OVERTIME_STAGES 5

static const char g_sOvertimeLines[][] =
{
	"vo/announcer_overtime.mp3", "vo/announcer_overtime2.mp3", "vo/announcer_overtime3.mp3"
};

bool g_bOvertime;
int g_iOvertimeFrom;                             // week progress when Overtime began
int g_iOvertimeStages;
int g_iOvertimeStagePoints[OVERTIME_STAGES];     // Overtime points everyone needs
char g_sOvertimeStageReward[OVERTIME_STAGES][64];
int g_iOvertimeOwn[MAXPLAYERS + 1];

void Overtime_Init()
{
	RegServerCmd("sm_community_overtime", Overtime_CmdAnnounce, "Plays TF2's Overtime announcer line for everyone (community goal, #1970).");
}

void Overtime_OnMapStart()
{
	for (int i = 0; i < sizeof(g_sOvertimeLines); i++)
	{
		PrecacheSound(g_sOvertimeLines[i], true);
	}
	LogMessage("Community goal Overtime: announcer and stages ready (#1970)");
}

public Action Overtime_CmdAnnounce(int args)
{
	int line = GetRandomInt(0, sizeof(g_sOvertimeLines) - 1);
	EmitSoundToAll(g_sOvertimeLines[line]);
	LogMessage("Community goal Overtime started: played %s (#1970)", g_sOvertimeLines[line]);
	return Plugin_Handled;
}

/** Reads the running week's stages; without them the week is not in Overtime. */
void Overtime_Load()
{
	g_bOvertime = false;
	g_iOvertimeStages = 0;
	JSONObject overtime = view_as<JSONObject>(TitanAPI_GetServerJSON("community.week.overtime"));
	if (overtime == null)
	{
		return;
	}
	g_iOvertimeFrom = overtime.HasKey("from") ? overtime.GetInt("from") : 0;
	JSONArray list = overtime.HasKey("stages") ? view_as<JSONArray>(overtime.Get("stages")) : null;
	for (int i = 0; list != null && i < list.Length && g_iOvertimeStages < OVERTIME_STAGES; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		g_iOvertimeStagePoints[g_iOvertimeStages] = row.GetInt("points");
		row.GetString("reward", g_sOvertimeStageReward[g_iOvertimeStages], sizeof(g_sOvertimeStageReward[]));
		TitanAPI_SanitizeRemoteText(g_sOvertimeStageReward[g_iOvertimeStages], sizeof(g_sOvertimeStageReward[]));
		g_iOvertimeStages++;
		delete row;
	}
	delete list;
	delete overtime;
	g_bOvertime = g_iOvertimeStages > 0;
}

void Overtime_OnPlayerUpdated(int client)
{
	g_iOvertimeOwn[client] = 0;
	if (g_bApi)
	{
		TitanAPI_GetInt(client, "community.overtimePoints", g_iOvertimeOwn[client]);
	}
}

/** Everyone's points since the goal was met, as seen from this server. */
int Overtime_Total()
{
	int points = Community_Total() - g_iOvertimeFrom;
	return points > 0 ? points : 0;
}

/** The stage everyone plays for now, from 0; -1 once all are done. */
int Overtime_Next()
{
	int points = Overtime_Total();
	for (int i = 0; i < g_iOvertimeStages; i++)
	{
		if (points < g_iOvertimeStagePoints[i])
		{
			return i;
		}
	}
	return -1;
}

/** The points of the next stage, or of the last one once all are done. */
int Overtime_Target()
{
	int next = Overtime_Next();
	return g_iOvertimeStagePoints[next < 0 ? g_iOvertimeStages - 1 : next];
}

/** The community page's text in Overtime: the next stage, what it gives, your part and time left. */
void Overtime_FormatAbout(int client, const char[] name, const char[] left, char[] out, int maxlen)
{
	char total[16], target[16], mine[16], gives[96], line[80];
	int next = Overtime_Next();
	Objective_Number(Overtime_Total(), total, sizeof(total));
	Objective_Number(Overtime_Target(), target, sizeof(target));
	Objective_Number(g_iOvertimeOwn[client] + Community_Pending(client), mine, sizeof(mine));
	if (next < 0)
	{
		strcopy(line, sizeof(line), "All stages are done");
	}
	else
	{
		FormatEx(line, sizeof(line), "Stage %d gives %s", next + 1, g_sOvertimeStageReward[next]);
	}
	Titan_WrapText(line, gives, sizeof(gives), TITAN_MENU_WIDTH);
	FormatEx(out, maxlen, "%s\n✔ Goal done\n \nOvertime: %s/%s\n%s\n \nYou in Overtime: +%s\nEnds in %s\n ", name, total, target, gives, mine, left);
}
