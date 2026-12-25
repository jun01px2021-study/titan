// titan-mvm: puts the file name back when a mission wrote a title over it (#1981). Every plugin and the
// website know a mission by that name. Looked at once a second and each time titan-mvm asks for the
// mission, so the other plugins read the file name as well.
//
// Log line (grep "mission title:"):
//   mission title: "<title>" is <file>
//   mission title: no mission of <map> calls itself "<title>"

#include "mission-title-pure.sp"

static char s_sTitle[PLATFORM_MAX_PATH];     // the last title looked up
static char s_sTitleFile[PLATFORM_MAX_PATH]; // its file, "" none

void Title_Init()
{
	CreateTimer(1.0, Title_Timer, _, TIMER_REPEAT);
}

void Title_OnMapEnd()
{
	s_sTitle[0] = '\0';
	s_sTitleFile[0] = '\0';
}

public Action Title_Timer(Handle timer)
{
	char path[PLATFORM_MAX_PATH];
	Mvm_PopPath(path, sizeof(path));
	return Plugin_Continue;
}

/** The loaded mission's file, like "scripts/population/mvm_bigrock_advanced1.pop", or "". */
void Mvm_PopPath(char[] path, int maxlen)
{
	path[0] = '\0';
	int resource = Mvm_ObjectiveResource();
	if (resource == -1)
	{
		return;
	}
	GetEntPropString(resource, Prop_Send, TITLE_PROP, path, maxlen);
	if (!Title_Is(path))
	{
		return;
	}
	if (!StrEqual(path, s_sTitle))
	{
		char map[PLATFORM_MAX_PATH];
		GetCurrentMap(map, sizeof(map));
		strcopy(s_sTitle, sizeof(s_sTitle), path);
		if (Title_Find(POPULATION_PATH, map, s_sTitle, s_sTitleFile, sizeof(s_sTitleFile)))
		{
			LogMessage("mission title: \"%s\" is %s", s_sTitle, s_sTitleFile);
		}
		else
		{
			LogMessage("mission title: no mission of %s calls itself \"%s\"", map, s_sTitle);
		}
	}
	if (s_sTitleFile[0] != '\0')
	{
		strcopy(path, maxlen, s_sTitleFile);
		SetEntPropString(resource, Prop_Send, TITLE_PROP, s_sTitleFile);
	}
}
