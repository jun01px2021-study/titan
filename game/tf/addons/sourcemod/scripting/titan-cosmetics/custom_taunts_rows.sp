// titan-cosmetics: the custom taunts (titantf/titan#1696), one row each:
// slug|name|classes|model. The same rows as packages/contracts/src/taunts.ts
// (scripts/game/custom-taunts.test.ts checks it). A new taunt is a new row at
// the END of both, its models in game/server/taunt-files.txt and its command
// "sm_<slug>" in CustomTaunts_Init. Classes have commas between them; "{class}"
// in the model stands for the dancer's class.
//
// A model is the class's own body with only the dance, under the name of the
// Kazotsky Kick's sequence (scripts/game/taunt_models.py).

#define CT_MAX 16
#define CT_SLUG_LEN 24
#define CT_NAME_LEN 32

static const char s_sTauntRows[][] =
{
	"floss|Floss|scout|models/titan/taunts/floss_scout_v4.mdl",
	"moonwalk|Moonwalk|scout,spy|models/titan/taunts/moonwalk_{class}_v1.mdl",
	"guitar|Air Guitar|sniper,demoman|models/titan/taunts/guitar_{class}_v1.mdl",
	"drums|Air Drums|pyro|models/titan/taunts/drums_{class}_v1.mdl",
	"jacks|Jumping Jacks|soldier,medic|models/titan/taunts/jacks_{class}_v1.mdl",
	"burpees|Burpees|heavy|models/titan/taunts/burpees_{class}_v1.mdl",
	"charleston|Charleston|demoman,engineer|models/titan/taunts/charleston_{class}_v1.mdl",
	"bodyroll|Body Roll|spy|models/titan/taunts/bodyroll_{class}_v1.mdl",
	"armpump|Arm Pump|heavy|models/titan/taunts/armpump_{class}_v1.mdl",
	"disco|Disco Reach|pyro|models/titan/taunts/disco_{class}_v1.mdl",
	"twostep|Two-Step|engineer,medic|models/titan/taunts/twostep_{class}_v1.mdl",
	"dab|Dab|sniper,pyro|models/titan/taunts/dab_{class}_v1.mdl",
	"ninjarun|Ninja Run|scout|models/titan/taunts/ninjarun_{class}_v1.mdl",
	"fistpump|Fist Pump|soldier|models/titan/taunts/fistpump_{class}_v1.mdl"
};

int g_iCustomTaunts;
char g_sCtSlug[CT_MAX][CT_SLUG_LEN];
char g_sCtName[CT_MAX][CT_NAME_LEN];
/** One bit per TFClassType. */
int g_iCtClasses[CT_MAX];
char g_sCtModel[CT_MAX][PLATFORM_MAX_PATH];

void CustomTaunts_ReadRows()
{
	char parts[4][PLATFORM_MAX_PATH], classes[9][16];
	g_iCustomTaunts = 0;
	for (int i = 0; i < sizeof(s_sTauntRows) && i < CT_MAX; i++)
	{
		ExplodeString(s_sTauntRows[i], "|", parts, sizeof(parts), sizeof(parts[]));
		strcopy(g_sCtSlug[i], CT_SLUG_LEN, parts[0]);
		strcopy(g_sCtName[i], CT_NAME_LEN, parts[1]);
		g_iCtClasses[i] = 0;
		int count = ExplodeString(parts[2], ",", classes, sizeof(classes), sizeof(classes[]));
		for (int j = 0; j < count; j++)
		{
			g_iCtClasses[i] |= 1 << view_as<int>(TF2_GetClass(classes[j]));
		}
		strcopy(g_sCtModel[i], PLATFORM_MAX_PATH, parts[3]);
		g_iCustomTaunts++;
	}
}

bool CustomTaunts_ForClass(int taunt, TFClassType class)
{
	return (g_iCtClasses[taunt] & (1 << view_as<int>(class))) != 0;
}

/** The model of the taunt for this class. */
void CustomTaunts_Model(int taunt, TFClassType class, char[] model, int maxlen)
{
	strcopy(model, maxlen, g_sCtModel[taunt]);
	ReplaceString(model, maxlen, "{class}", g_sClassKeys[class]);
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
