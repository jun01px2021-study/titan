// The x1000 weapon list of titan.tf's Balance Workshop (titantf/titan#1706), over configs/x1000.default.txt.
//
// Staff accept a change on the website, which makes a new version of the list. The server asks for the newest
// version once a map, a few seconds in, so a change is in use from the next map change on. The answer is kept in
// data/tf2x1000_balance.json: that copy is put over the config file whenever the file is read, also while the
// website cannot be reached. Version 0 is "nobody changed the list": the config file alone.
//
// titan-api and the JSON extension are optional: without them the config file is the list, as before. A server
// that plays another list (tf2x1000_list) keeps its own.

#define BALANCE_LIST       "x1000"
#define BALANCE_FILE       "data/tf2x1000_balance.json"
#define BALANCE_ASK_AFTER  5.0   // seconds after the config file is read: the map's settings are in by then
#define BALANCE_ASK_UNTIL  120.0 // later in a map no new list comes in: players would have two lists at once
#define BALANCE_CHAT_AFTER 45.0  // most players are back from the map change
#define BALANCE_ATTRIBUTES 15    // of one weapon, as the website allows
#define BALANCE_CHAT_NAMES 3

bool balanceApplying; // the saved copy goes in on the next frame
bool balanceAsking;   // a question is planned or on its way
bool balanceAnswered; // this map's answer is in

/** Without these the plugin still loads on a server that has no JSON extension. */
void Balance_MarkOptional()
{
	MarkNativeAsOptional("JSON.ToFile");
	MarkNativeAsOptional("JSONObject.JSONObject");
	MarkNativeAsOptional("JSONObject.FromFile");
	MarkNativeAsOptional("JSONObject.Get");
	MarkNativeAsOptional("JSONObject.GetInt");
	MarkNativeAsOptional("JSONObject.GetString");
	MarkNativeAsOptional("JSONObject.HasKey");
	MarkNativeAsOptional("JSONObject.SetInt");
	MarkNativeAsOptional("JSONArray.Get");
	MarkNativeAsOptional("JSONArray.GetString");
	MarkNativeAsOptional("JSONArray.Length.get");
}

bool Balance_HasJson()
{
	return GetFeatureStatus(FeatureType_Native, "JSONObject.FromFile") == FeatureStatus_Available;
}

/** Whether this server plays the default list: another one is not titan.tf's x1000 list. */
bool Balance_OwnsList()
{
	char list[16];
	cvarList.GetString(list, sizeof(list));
	TrimString(list);
	return cvarEnabled.BoolValue && (!list[0] || StrEqual(list, "default"));
}

/** The config file was read (again): the saved copy goes over it, and titan.tf is asked once a map. */
void Balance_FileRead()
{
	if(!Balance_HasJson())
	{
		return;
	}

	if(!balanceApplying)
	{
		balanceApplying = true;
		RequestFrame(Balance_ApplySaved); // in a call of its own: a broken copy stops only that
	}
	Balance_Plan(BALANCE_ASK_AFTER);
}

void Balance_Plan(float seconds)
{
	if(!balanceAsking && !balanceAnswered)
	{
		balanceAsking = true;
		CreateTimer(seconds, Balance_Ask, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

void Balance_MapEnd()
{
	balanceAsking = false;
	balanceAnswered = false;
}

/** titan-api starts later than this plugin, or the website was away for a moment. */
public void TitanAPI_OnReady()
{
	Balance_Retry();
}

public void TitanAPI_OnStateChanged(TitanApiState oldState, TitanApiState newState)
{
	if(newState == TitanApi_Online)
	{
		Balance_Retry();
	}
}

void Balance_Retry()
{
	if(itemInfoTrie != null && Balance_HasJson() && Balance_OwnsList())
	{
		Balance_Plan(1.0);
	}
}

public Action Balance_Ask(Handle timer)
{
	balanceAsking = false;
	if(GetGameTime() > BALANCE_ASK_UNTIL || !Balance_OwnsList() || !LibraryExists(TITAN_API_LIBRARY)
		|| GetFeatureStatus(FeatureType_Native, "TitanAPI_Get") != FeatureStatus_Available)
	{
		return Plugin_Stop;
	}

	balanceAsking = true;
	TitanAPI_Get("/balance/" ... BALANCE_LIST, null, Balance_OnList);
	return Plugin_Stop;
}

public void Balance_OnList(int httpStatus, JSON body, const char[] error, any data)
{
	balanceAsking = false;
	if(httpStatus != 200 || body == null)
	{
		LogMessage("x1000 list: no answer from titan.tf (%d %s), the last one stays", httpStatus, error);
		return;
	}
	if(GetGameTime() > BALANCE_ASK_UNTIL || !Balance_OwnsList())
	{
		return;
	}

	balanceAnswered = true;
	JSONObject list = view_as<JSONObject>(body);
	int version = list.GetInt("version");
	if(version == 0)
	{
		Balance_Forget();
		LogMessage("x1000 list: version 0, the config file");
	}
	else
	{
		Balance_Save(list);
		LogMessage("x1000 list: version %d from titan.tf, %d weapon keys", version, Balance_Apply(list));
	}

	Balance_Report(version);
	Balance_PlanChat(list);
}

/** Tells the website which version is in use here. */
void Balance_Report(int version)
{
	if(GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available)
	{
		return;
	}

	JSONObject report = new JSONObject();
	report.SetInt("version", version);
	TitanAPI_Post("/balance/" ... BALANCE_LIST ... "/loaded", report, Balance_OnReported);
	delete report;
}

public void Balance_OnReported(int httpStatus, JSON body, const char[] error, any data)
{
	if(httpStatus != 200)
	{
		LogMessage("x1000 list: titan.tf did not take the report (%d %s)", httpStatus, error);
	}
}

/******************************************************************

The saved copy

******************************************************************/

void Balance_Path(char[] path, int length)
{
	BuildPath(Path_SM, path, length, BALANCE_FILE);
}

/** Written beside the old copy first, so a server that stops halfway keeps a whole file. */
void Balance_Save(JSONObject list)
{
	char path[PLATFORM_MAX_PATH], fresh[PLATFORM_MAX_PATH];
	Balance_Path(path, sizeof(path));
	Format(fresh, sizeof(fresh), "%s.new", path);
	if(!list.ToFile(fresh) || !RenameFile(path, fresh))
	{
		LogError("x1000 list: could not write %s", path);
	}
}

/** Back to the config file: the copy goes away and the file is read again. */
void Balance_Forget()
{
	char path[PLATFORM_MAX_PATH];
	Balance_Path(path, sizeof(path));
	if(FileExists(path))
	{
		DeleteFile(path);
		LoadFileIntoTrie("default", "tf2x1000_base_items");
	}
}

public void Balance_ApplySaved(any data)
{
	balanceApplying = false;
	char path[PLATFORM_MAX_PATH];
	Balance_Path(path, sizeof(path));
	if(!Balance_OwnsList() || !FileExists(path))
	{
		return;
	}

	JSONObject list = JSONObject.FromFile(path);
	if(list == null)
	{
		return;
	}
	int version = list.GetInt("version");
	int keys = Balance_Apply(list);
	delete list;
	LogMessage("x1000 list: version %d from the saved copy, %d weapon keys", version, keys);
}

/******************************************************************

The list in memory

******************************************************************/

/** Puts every weapon of the list over the default one; returns the item ids and classes it did. */
int Balance_Apply(JSONObject list)
{
	if(!list.HasKey("weapons"))
	{
		return 0;
	}

	int done;
	JSONArray weapons = view_as<JSONArray>(list.Get("weapons"));
	for(int i = 0; i < weapons.Length; i++)
	{
		JSONObject weapon = view_as<JSONObject>(weapons.Get(i));
		done += Balance_ApplyWeapon(weapon);
		delete weapon;
	}
	delete weapons;
	return done;
}

int Balance_ApplyWeapon(JSONObject weapon)
{
	char names[BALANCE_ATTRIBUTES][64];
	char values[BALANCE_ATTRIBUTES][8]; // ApplyItemStats reads eight characters
	JSONArray attributes = view_as<JSONArray>(weapon.Get("attributes"));
	int count = attributes.Length;
	if(count > BALANCE_ATTRIBUTES)
	{
		count = BALANCE_ATTRIBUTES;
	}
	for(int i = 0; i < count; i++)
	{
		JSONObject attribute = view_as<JSONObject>(attributes.Get(i));
		attribute.GetString("name", names[i], sizeof(names[]));
		attribute.GetString("value", values[i], sizeof(values[]));
		delete attribute;
	}
	delete attributes;

	JSONArray keys = view_as<JSONArray>(weapon.Get("keys"));
	int done = keys.Length;
	char key[64], entry[64];
	for(int k = 0; k < done; k++)
	{
		keys.GetString(k, key, sizeof(key));
		for(int i = 0; i < count; i++)
		{
			Format(entry, sizeof(entry), "default__%s_%i_name", key, i);
			itemInfoTrie.SetString(entry, names[i]);
			Format(entry, sizeof(entry), "default__%s_%i_val", key, i);
			itemInfoTrie.SetString(entry, values[i]);
		}
		Format(entry, sizeof(entry), "default__%s_size", key);
		itemInfoTrie.SetValue(entry, count);
	}
	delete keys;
	return done;
}

/******************************************************************

The chat line

******************************************************************/

/** One line for everyone when this map plays with other values than the last one. */
void Balance_PlanChat(JSONObject list)
{
	if(!list.HasKey("changed"))
	{
		return;
	}

	JSONArray changed = view_as<JSONArray>(list.Get("changed"));
	int count = changed.Length;
	char names[160], name[64];
	for(int i = 0; i < count && i < BALANCE_CHAT_NAMES; i++)
	{
		changed.GetString(i, name, sizeof(name));
		Format(names, sizeof(names), "%s%s%s", names, i ? ", " : "", name);
	}
	delete changed;
	if(count == 0)
	{
		return;
	}

	if(count > BALANCE_CHAT_NAMES)
	{
		Format(names, sizeof(names), "%s and %d more", names, count - BALANCE_CHAT_NAMES);
	}
	TitanAPI_SanitizeRemoteText(names, sizeof(names));
	DataPack pack;
	CreateDataTimer(BALANCE_CHAT_AFTER, Balance_Chat, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteString(names);
}

public Action Balance_Chat(Handle timer, DataPack pack)
{
	char names[160];
	pack.Reset();
	pack.ReadString(names, sizeof(names));
	PrintToChatAll(TITAN_TAG ... "New weapon stats: %s. Type !news to see them.", names);
	return Plugin_Stop;
}
