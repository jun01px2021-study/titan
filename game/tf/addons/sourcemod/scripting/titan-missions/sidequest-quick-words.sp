// titan-missions: the word lists of the quick kinds (#1370), verbatim from the
// retired quick challenges (titan-challenges/quick_words.sp).

static const char s_sSqFindWords[][] =
{
	"apology", "begin", "decade", "courage", "dismiss", "impound", "motif", "other", "photocopy",
	"no", "launch", "love", "or", "pie", "specimen", "survey", "seem", "wife", "turkey", "tree"
};

static const char s_sSqWords[][] =
{
	"access", "accurate", "acquisition", "advice", "age", "agony", "agriculture", "amber", "ankle",
	"annual", "applaud", "arch", "archive", "arena", "arrogant", "as", "assessment", "atmosphere",
	"award", "bake", "ballot", "basic", "basis", "belong", "bomber", "boot", "bow", "brand", "brick",
	"bring", "budge", "bulb", "calendar", "calm", "campaign", "carbon", "cathedral", "charity",
	"cheek", "childish", "choose", "civilian", "classify", "clear", "close", "coach", "collect",
	"column", "combine", "comment", "complex", "computing", "concept", "contract", "convulsion",
	"corpse", "coup", "crackpot", "deficit", "define", "delay", "deprivation", "devote", "dictate",
	"die", "disappointment", "discreet", "discrimination", "dish", "displace", "divorce", "draft",
	"drama", "dress", "dressing", "economist", "education", "efflux", "electron", "emphasis",
	"employ", "ensure", "entertainment", "evening", "excavation", "expression", "faint", "fairy",
	"fashion", "fate", "favourite", "fear", "feeling", "field", "finished", "fireplace", "fit",
	"float", "folklore", "forestry", "forget", "formation", "freckle", "frequency", "fresh", "fuel",
	"funny", "gasp", "gem", "girlfriend", "glove", "go", "gold", "governor", "gown", "grind", "groan",
	"guess", "guilt", "happen", "harbor", "haunt", "helmet", "herd", "hierarchy", "hilarious",
	"houseplant", "housing", "humanity", "hypothesize", "ice", "ignorance", "immune", "impress",
	"inappropriate", "incongruous", "infection", "inhabitant", "instal", "insure", "interrupt",
	"invisible", "jockey", "judge", "jury", "kettle", "kidnap", "lamp", "legend", "lifestyle", "low",
	"mail", "matter", "meet", "middle", "miserable", "monkey", "moon", "mosaic", "mosquito", "mother",
	"motivation", "need", "noble", "offspring", "operation", "opposed", "orange", "organize",
	"passage", "password", "payment", "pen", "pick", "platform", "plead", "policeman", "poll", "pool",
	"porter", "practical", "pray", "prefer", "preoccupation", "prescription", "presidential",
	"prevent", "provide", "provoke", "publish", "quality", "quota", "rack", "rain", "random",
	"rational", "realize", "recession", "reckless", "red", "regard", "regular", "reinforce",
	"reliance", "research", "retreat", "reverse", "right", "river", "rocket", "rub", "safari", "sand",
	"science", "scream", "screw", "script", "seat", "second", "secretary", "series", "shallow",
	"shame", "shark", "shave", "shelf", "shelter", "shortage", "slave", "smooth", "snake", "sodium",
	"soldier", "soprano", "spring", "sticky", "stir", "stomach", "storm", "straw", "stroke", "sum",
	"suntan", "superior", "swop", "team", "tender", "tense", "timetable", "tissue", "track", "trance",
	"transform", "troop", "tropical", "unit", "update", "vain", "van", "vehicle", "velvet", "village",
	"volunteer", "vote", "week", "welfare", "red", "blue", "scout", "soldier", "pyro", "demoman",
	"heavy", "engineer", "medic", "sniper", "spy", "mannco", "saxton", "hale", "gray", "mann",
	"blutarch", "redmond", "pauling", "merasmus", "monoculus", "vagineer", "deathrun", "slender",
	"refined", "reclaimed", "hats", "warpaint", "scrap", "spycrab", "normal", "unique", "vintage",
	"genuine", "strange", "unusual", "haunted", "collectors", "decorated", "selfmade", "community",
	"valve", "civilian", "freelance", "mercenary", "commando", "assassin", "elite", "sentry",
	"dispenser", "teleporter", "entrance", "exit", "titan", "tf2"
};

static const char s_sSqClassWords[][] =
{
	"scout", "soldier", "pyro", "demoman", "heavy", "engineer", "medic", "sniper", "spy"
};

/** `count` different numbers from 0 to `most` - 1, in a random order (`count` is never more than `most`). */
static void SideQuestWords_Draw(int[] picks, int count, int most)
{
	for (int i = 0; i < count; i++)
	{
		bool fresh = false;
		while (!fresh)
		{
			picks[i] = GetRandomInt(0, most - 1);
			fresh = true;
			for (int other = 0; other < i && fresh; other++)
			{
				fresh = picks[other] != picks[i];
			}
		}
	}
}

/** `count` (at most 8) different words, with spaces between. */
void SideQuestWords_Some(int count, char[] out, int maxlen)
{
	int picks[8];
	SideQuestWords_Draw(picks, count, sizeof(s_sSqWords));
	out[0] = '\0';
	for (int i = 0; i < count; i++)
	{
		Format(out, maxlen, "%s%s%s", out, i == 0 ? "" : " ", s_sSqWords[picks[i]]);
	}
}

/** Four different classes in a random order: "medic, spy, scout, pyro". */
void SideQuestWords_Classes(char[] out, int maxlen)
{
	int picks[4];
	SideQuestWords_Draw(picks, sizeof(picks), sizeof(s_sSqClassWords));
	out[0] = '\0';
	for (int i = 0; i < sizeof(picks); i++)
	{
		Format(out, maxlen, "%s%s%s", out, i == 0 ? "" : ", ", s_sSqClassWords[picks[i]]);
	}
}

/** The same words as `list` (four, ", " between) in another random order. */
void SideQuestWords_Shuffle(const char[] list, char[] out, int maxlen)
{
	char words[4][16];
	int count = ExplodeString(list, ", ", words, sizeof(words), sizeof(words[]));
	int picks[4];
	SideQuestWords_Draw(picks, count, count);
	out[0] = '\0';
	for (int i = 0; i < count; i++)
	{
		Format(out, maxlen, "%s%s%s", out, i == 0 ? "" : ", ", words[picks[i]]);
	}
}

/** The class nobody or the fewest humans play now, as TF2 names it; `label` for the players. */
int SideQuestWords_RareClass(char[] label, int maxlen)
{
	int counts[sizeof(s_sSqClassWords)];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			continue;
		}
		int plays = view_as<int>(TF2_GetPlayerClass(client));
		for (int i = 0; i < sizeof(s_sSqClassWords); i++)
		{
			counts[i] += view_as<int>(TF2_GetClass(s_sSqClassWords[i])) == plays ? 1 : 0;
		}
	}
	int order[sizeof(s_sSqClassWords)];
	SideQuestWords_Draw(order, sizeof(order), sizeof(order));
	int best = order[0];
	for (int i = 1; i < sizeof(order); i++)
	{
		if (counts[order[i]] < counts[best])
		{
			best = order[i];
		}
	}
	strcopy(label, maxlen, s_sSqClassWords[best]);
	label[0] = CharToUpper(label[0]);
	return view_as<int>(TF2_GetClass(s_sSqClassWords[best]));
}

/** A word of the "find the sentence" list. */
void SideQuestWords_Find(char[] out, int maxlen)
{
	strcopy(out, maxlen, s_sSqFindWords[GetRandomInt(0, sizeof(s_sSqFindWords) - 1)]);
}
