// titan-cosmetics: the custom taunts (titantf/titan#1696), one row each:
// slug|name|class|model. The same rows as packages/contracts/src/taunts.ts
// (scripts/game/custom-taunts.test.ts checks it). A new taunt is a new row at
// the END of both, its model in game/server/taunt-files.txt and its command
// "sm_<slug>" in CustomTaunts_Init.
//
// A model holds only animations (no mesh) for the skeleton of its class, with
// the dance under the name of the Kazotsky Kick's sequences.

#define CT_MAX 16
#define CT_SLUG_LEN 24
#define CT_NAME_LEN 32

static const char s_sTauntRows[][] =
{
	"floss|Floss|scout|models/titan/taunts/floss_scout_v2.mdl"
};

int g_iCustomTaunts;
char g_sCtSlug[CT_MAX][CT_SLUG_LEN];
char g_sCtName[CT_MAX][CT_NAME_LEN];
TFClassType g_eCtClass[CT_MAX];
char g_sCtModel[CT_MAX][PLATFORM_MAX_PATH];

void CustomTaunts_ReadRows()
{
	char parts[4][PLATFORM_MAX_PATH];
	g_iCustomTaunts = 0;
	for (int i = 0; i < sizeof(s_sTauntRows) && i < CT_MAX; i++)
	{
		ExplodeString(s_sTauntRows[i], "|", parts, sizeof(parts), sizeof(parts[]));
		strcopy(g_sCtSlug[i], CT_SLUG_LEN, parts[0]);
		strcopy(g_sCtName[i], CT_NAME_LEN, parts[1]);
		g_eCtClass[i] = TF2_GetClass(parts[2]);
		strcopy(g_sCtModel[i], PLATFORM_MAX_PATH, parts[3]);
		g_iCustomTaunts++;
	}
}

/** The taunt with this slug; -1 when there is none. */
int CustomTaunts_BySlug(const char[] slug)
{
	for (int i = 0; i < g_iCustomTaunts; i++)
	{
		if (StrEqual(g_sCtSlug[i], slug, false))
		{
			return i;
		}
	}
	return -1;
}
