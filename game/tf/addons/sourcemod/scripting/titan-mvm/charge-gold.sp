// titan-mvm: the gold body of an Australium robot (#1711). charge-look.sp asks for it; a robot without
// a gold model here (Spy, Medic, Engineer, a mission's own model) keeps the tint.
//
// The robot's custom model, which the game draws anyway, becomes our gold copy of it
// (titan/gold-robot): no entity, no wearable. On death it stays on, so the one body the game makes is
// gold too and there is never a second one (#1654). The next spawn takes it off, before the mission
// gives the bot its new model.
//
// The files: scripts/game/golden-models.py makes them, setup-golden.sh puts them on the server. They
// are offered from a map start only: a player who is in the game already could not download them.

static const char s_sGoldParts[][] = { ".mdl", ".vvd", ".dx90.vtx", ".phy" };
static const char s_sGoldMaterial[] = "materials/models/titan/golden/gold.vmt";
static bool s_bGoldReady[TITAN_GOLD_ROBOTS];

void Gold_OnMapStart()
{
	for (int index = 0; index < TITAN_GOLD_ROBOTS; index++)
	{
		s_bGoldReady[index] = false;
	}
	if (!Mvm_MapContains("mvm_") && !Visitor_MapMayHave())
	{
		return;
	}
	int ready = 0;
	int bytes = 0;
	bool material = FileExists(s_sGoldMaterial, true) && Gold_MayOffer(s_sGoldMaterial);
	for (int index = 0; material && index < TITAN_GOLD_ROBOTS; index++)
	{
		s_bGoldReady[index] = Gold_Offer(index, bytes);
		ready += s_bGoldReady[index] ? 1 : 0;
	}
	if (ready > 0)
	{
		AddFileToDownloadsTable(s_sGoldMaterial);
	}
	LogMessage("Australium robots: %d of %d gold robot models ready (%d KB on disk, the others keep the tint)", ready, TITAN_GOLD_ROBOTS, bytes / 1024);
}

/** All files of this robot into the downloads table, and its model precached. False when one is missing. */
static bool Gold_Offer(int index, int &bytes)
{
	char model[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	Titan_GoldRobotModel(index, model, sizeof(model));
	int size = 0;
	for (int part = 0; part < sizeof(s_sGoldParts); part++)
	{
		Gold_Part(model, part, path, sizeof(path));
		if (!FileExists(path, true) || !Gold_MayOffer(path))
		{
			return false;
		}
		size += FileSize(path, true);
	}
	for (int part = 0; part < sizeof(s_sGoldParts); part++)
	{
		Gold_Part(model, part, path, sizeof(path));
		AddFileToDownloadsTable(path);
	}
	bytes += size;
	return PrecacheModel(model, true) > 0;
}

static void Gold_Part(const char[] model, int part, char[] path, int maxlen)
{
	strcopy(path, maxlen, model);
	ReplaceString(path, maxlen, ".mdl", s_sGoldParts[part], false);
}

/** Every player here has the file or gets it while joining: nobody is in yet, or this map listed it before. */
static bool Gold_MayOffer(const char[] path)
{
	int table = FindStringTable("downloadables");
	if (table != INVALID_STRING_TABLE && FindStringIndex(table, path) != INVALID_STRING_INDEX)
	{
		return true;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !IsFakeClient(client))
		{
			return false;
		}
	}
	return true;
}

/** Puts the gold body on. True while the robot wears it, false for a robot that has none. */
bool Gold_Dress(int client)
{
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
	if (StrContains(model, TITAN_GOLD_ROBOT_DIR, false) == 0)
	{
		return true;
	}
	int index = Titan_GoldRobotFor(model);
	if (index == -1 || !s_bGoldReady[index])
	{
		return false;
	}
	Titan_GoldRobotModel(index, model, sizeof(model));
	Gold_SetModel(client, model);
	return true;
}

/** Gives the robot TF2's own model back; does nothing when something else is on it. */
void Gold_Undress(int client)
{
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
	if (Titan_StockRobotOf(model, sizeof(model), GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0))
	{
		PrecacheModel(model, true);
		Gold_SetModel(client, model);
	}
}

static void Gold_SetModel(int client, const char[] model)
{
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
}
