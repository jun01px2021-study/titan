// titan-cosmetics: our own gold and ice models of worn cosmetics and held weapons
// (titantf/titan#1487, #1549). skin_covers.sp and skin_weapons.sp show one in place of the
// stock model wherever there is one; for the rest they have their own second best.
//
// The list is skin_cast_data.sp, the files come from scripts/game/cast_models.py and are on
// disk from game/server/setup-golden.sh. A cosmetic's model has two skins, gold and ice, a
// weapon's gold alone. Here: which are on this server, the downloads table, and stock -> ours.
//
// A model is precached when a player first needs it, so a map does not carry all of them.
// Log, once per map: how many are ready.

#define SKIN_CAST_DIR "models/titan/cast/"

/** Stock model path -> row of g_sSkinCast, for the rows whose files are all here (this map). */
static StringMap s_hRows;
/** Model index of a row, 0 until a player needs it (this map). */
static int s_iModel[sizeof(g_sSkinCast)];

/** Map start: puts every model whose three files are on the server in the downloads table. */
void SkinCast_OnMapStart()
{
	static const char parts[][] = { ".mdl", ".vvd", ".dx90.vtx" };
	char path[PLATFORM_MAX_PATH];
	delete s_hRows;
	s_hRows = new StringMap();
	bool material = SkinStatue_HasMaterials();
	for (int row = 0; row < sizeof(g_sSkinCast); row++)
	{
		s_iModel[row] = 0;
		bool here = material;
		for (int i = 0; i < sizeof(parts) && here; i++)
		{
			FormatEx(path, sizeof(path), "%s%s%s", SKIN_CAST_DIR, g_sSkinCast[row], parts[i]);
			here = FileExists(path, true);
		}
		if (!here)
		{
			continue;
		}
		for (int i = 0; i < sizeof(parts); i++)
		{
			FormatEx(path, sizeof(path), "%s%s%s", SKIN_CAST_DIR, g_sSkinCast[row], parts[i]);
			AddFileToDownloadsTable(path);
		}
		FormatEx(path, sizeof(path), "models/%s.mdl", g_sSkinCast[row]);
		s_hRows.SetValue(path, row);
	}
	LogMessage("Golden and Ice skins: %d of %d cosmetic and weapon models of our own ready.", s_hRows.Size, sizeof(g_sSkinCast));
}

/** Our model for the model of index `model` that `entity` shows, or 0 when there is none. */
int SkinCast_Of(int entity, int model)
{
	if (s_hRows == null)
	{
		return 0;
	}
	char path[PLATFORM_MAX_PATH];
	if (model > 0)
	{
		int table = FindStringTable("modelprecache");
		if (table == INVALID_STRING_TABLE || model >= GetStringTableNumStrings(table))
		{
			return 0;
		}
		ReadStringTable(table, model, path, sizeof(path));
	}
	else
	{
		// A model the game loads on demand has no name in the table.
		GetEntPropString(entity, Prop_Data, "m_ModelName", path, sizeof(path));
	}
	for (int i = 0; path[i] != '\0'; i++)
	{
		path[i] = path[i] == '\\' ? '/' : CharToLower(path[i]);
	}
	int row;
	if (!s_hRows.GetValue(path, row))
	{
		return 0;
	}
	if (s_iModel[row] == 0)
	{
		FormatEx(path, sizeof(path), "%s%s.mdl", SKIN_CAST_DIR, g_sSkinCast[row]);
		s_iModel[row] = PrecacheModel(path, true);
	}
	return s_iModel[row];
}
