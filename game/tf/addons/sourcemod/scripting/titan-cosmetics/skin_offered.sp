// titan-cosmetics: which of our class models a first join downloads (titantf/titan#1690).
//
// A statue skin and a fitted skin have one model per class, four files each, and TF2 fetches the files of a join
// one by one. Players of one server wear a handful of these models. So only those are offered: the skins saved by
// the players of the last SKIN_OFFER_DAYS days (TitanAPI_ReadSavedSkins) and those of everyone seen since this
// plugin loaded. The list changes at a map start only.
//
// Every model stays on the server and in the menu. A skin that nobody here had before shows at once to players with
// Titan Launcher, whose pack has all of these files. For the others the class model stands in, as for a player who
// turned downloads off (skin_viewers.sp), until the next map offers it.
//
// While the saved skins cannot be read, or go back less than those days, every model is offered.

#define SKIN_OFFER_DAYS 3
/** The statue skins (STATUE_*), then the fitted ones (SkinFitted_Kind). */
#define SKIN_OFFER_STATUES 3
#define SKIN_OFFER_SKINS 5

/** Somebody here has this skin on this class. Never cleared: the plugin loads again with every release. */
static bool s_bUsed[SKIN_OFFER_SKINS][10];
/** The saved skins are in s_bUsed. */
static bool s_bKnown;
/** Model -> it is in this map's downloads table; one that is not in here is not ours to offer. */
static StringMap s_Models;

/** Before the models are offered (SkinStatue_OnMapStart, SkinFitted_OnMapStart). */
void SkinOffered_OnMapStart()
{
	if (s_Models == null)
	{
		s_Models = new StringMap();
	}
	s_Models.Clear();
	if (s_bKnown || !g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_ReadSavedSkins") != FeatureStatus_Available)
	{
		return;
	}
	int now = GetTime();
	int oldest = TitanAPI_ReadSavedSkins(SkinOffered_OnSaved, now - SKIN_OFFER_DAYS * 86400);
	s_bKnown = oldest > 0 && now - oldest >= SKIN_OFFER_DAYS * 86400;
}

/** `path`: "cosmetics.skins.<class key>". */
static void SkinOffered_OnSaved(const char[] path, const char[] skin, int savedAt)
{
	for (int cls = 1; cls < sizeof(g_sClassKeys); cls++)
	{
		if (StrEqual(path[16], g_sClassKeys[cls]))
		{
			SkinOffered_Note(skin, cls);
			return;
		}
	}
}

/** A player here has this skin saved for this class: the next map offers its model. */
void SkinOffered_Note(const char[] skin, int cls)
{
	int slot = SkinOffered_Slot(skin);
	if (slot != -1 && cls >= 1 && cls <= 9)
	{
		s_bUsed[slot][cls] = true;
	}
}

/** The place of a menu value in s_bUsed, -1 for a skin without models of ours. */
static int SkinOffered_Slot(const char[] skin)
{
	int statue = Skin_Statue(skin);
	if (statue != -1)
	{
		return statue;
	}
	int fitted = SkinFitted_Kind(skin);
	return fitted != -1 ? SKIN_OFFER_STATUES + fitted : -1;
}

/** At map start: the model that `skin` has on this class, its files into the downloads table when it is in use. */
void SkinOffered_Model(const char[] model, const char[] skin, int cls)
{
	int slot = SkinOffered_Slot(skin);
	if (!s_bKnown || slot == -1 || s_bUsed[slot][cls] || (slot == STATUE_GOLD && SkinOffered_GoldZombies()))
	{
		Titan_AddModelDownloads(model);
		s_Models.SetValue(model, true);
		return;
	}
	// Two skins may share one model: the other one may have offered it.
	s_Models.SetValue(model, false, false);
}

/** On these maps the Australium zombie robots of titan-mvm wear the gold body of any class (charge-gold.sp, #1846). */
static bool SkinOffered_GoldZombies()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	return StrContains(map, "mvm_", false) != -1
		&& (StrContains(map, "ghost", false) != -1 || StrContains(map, "_event", false) != -1 || StrContains(map, "hallow", false) != -1);
}

/** A model of ours that this map does not offer: only Titan Launcher's players have it. */
bool SkinOffered_IsLeftOut(const char[] model)
{
	bool offered = true;
	return s_Models != null && s_Models.GetValue(model, offered) && !offered;
}

/** After all models: how many a first join gets. */
void SkinOffered_Log()
{
	int offered = 0;
	bool is = false;
	char model[PLATFORM_MAX_PATH];
	StringMapSnapshot models = s_Models.Snapshot();
	for (int i = 0; i < models.Length; i++)
	{
		models.GetKey(i, model, sizeof(model));
		offered += s_Models.GetValue(model, is) && is ? 1 : 0;
	}
	LogMessage("Skins: a first join downloads %d of %d class models%s.", offered, models.Length, s_bKnown ? ", those in use here" : "");
	delete models;
}

/** The player just picked this skin: tells them who does not see it yet. */
void SkinOffered_Tell(int client, const char[] skin, int cls)
{
	char model[PLATFORM_MAX_PATH];
	int statue = Skin_Statue(skin);
	if (statue != -1)
	{
		if (!SkinStatue_ModelOf(cls, statue, model, sizeof(model)))
		{
			return;
		}
	}
	else
	{
		strcopy(model, sizeof(model), skin);
		SkinFitted_Resolve(model, sizeof(model), cls);
	}
	if (SkinOffered_IsLeftOut(model))
	{
		Cosmetics_Reply(client, "Players with Titan Launcher see it now, everyone else from the next map.");
	}
}
