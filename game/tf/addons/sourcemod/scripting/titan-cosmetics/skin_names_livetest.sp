// titan-cosmetics: live test of the item names a player can read (test build
// only, `#if defined TITAN_LIVETEST`; titantf/titan#1594). Rafmod, on the MvM
// servers, lists item names in the key hint panel: after each upgrade bought, in
// the upgrade station and on the inspect key, of the player or of a teammate.
// Covers of the Golden, Silver and Ice skins (skin_copy.sp) may not be in there.
//
// `sm_titantest_names`, on an MvM map with Rafmod and nobody playing, brings nine
// bots of its own, one per class. With each of the three skins, on every weapon,
// first person covers too:
//   - the item the game finds in each weapon slot is no cover;
//   - no text the bot gets names one: a buy for each slot, then all pages of the
//     inspect key, on itself and on a teammate;
//   - a new Huntsman that is out as a wrench (skin_bow.sp) puts no such name on the
//     screen: skin-hint.inc takes it out of the text.
// Every text and every cover is printed too ([NAMES] lines), to read and compare.

#define NAMESTEST_TICK 0.5
/** Rafmod shows a page for 5 seconds, and 6 at most. */
#define NAMESTEST_WAIT 70
#define NAMESTEST_WORD "Golden Wrench"

enum NamesStep
{
	NamesStep_Start = 0,
	NamesStep_Dress,
	NamesStep_Self,
	NamesStep_Mate,
	NamesStep_Bow,
}

static const int s_iNamesSlots[] = { 0, 1, 2, 3, 4, 5, 6, 9 };
static const int s_iNamesBows[] = { 56, 1005, 1092 };
static int s_iNamesBot[10];
static NamesStep s_eNamesStep;
static int s_iNamesKind;
static int s_iNamesWait;
static char s_sNamesWhat[MAXPLAYERS + 1][64];
static int s_iNamesPages[MAXPLAYERS + 1];
static int s_iNamesBad[MAXPLAYERS + 1];
static bool s_bNamesEnd[MAXPLAYERS + 1];
static int s_iNamesHeld;
static Handle s_hNamesSlot;
static Handle s_hNamesInspect;

void NamesLiveTest_Init()
{
	RegServerCmd("sm_titantest_names", Command_NamesLiveTest, "Live test: no cover of a skin is in Rafmod's list of names (#1594)");
}

public Action Command_NamesLiveTest(int args)
{
	TitanTest_Begin("names");
	ConVar list = FindConVar("sig_attr_display"), fast = FindConVar("sig_perf_func_optimize");
	if (list == null || GameRules_GetProp("m_bPlayingMannVsMachine") == 0)
	{
		TitanTest_Check(true, "no Rafmod or no MvM map: nothing lists item names here");
		TitanTest_End();
		return Plugin_Handled;
	}
	PrintToServer("[NAMES] sig_attr_display %d, sig_perf_func_optimize %d", list.IntValue, fast == null ? -1 : fast.IntValue);
	if (s_hNamesSlot == null)
	{
		StartPrepSDKCall(SDKCall_Player);
		PrepSDKCall_SetSignature(SDKLibrary_Server, "@_ZN9CTFPlayer23GetEntityForLoadoutSlotEib", 0);
		PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
		PrepSDKCall_AddParameter(SDKType_Bool, SDKPass_Plain);
		PrepSDKCall_SetReturnInfo(SDKType_CBaseEntity, SDKPass_Pointer);
		s_hNamesSlot = EndPrepSDKCall();
		StartPrepSDKCall(SDKCall_Player);
		PrepSDKCall_SetSignature(SDKLibrary_Server, "@_ZN9CTFPlayer20InspectButtonPressedEv", 0);
		s_hNamesInspect = EndPrepSDKCall();
		HookUserMessage(GetUserMessageId("KeyHintText"), NamesLiveTest_OnText);
	}
	if (!TitanTest_Check(s_hNamesSlot != null && s_hNamesInspect != null, "GetEntityForLoadoutSlot and InspectButtonPressed of CTFPlayer found"))
	{
		TitanTest_End();
		return Plugin_Handled;
	}
	for (int cls = 1; cls <= 9; cls++)
	{
		char name[32];
		FormatEx(name, sizeof(name), "Names %s", g_sClassNames[cls]);
		int bot = CreateFakeClient(name);
		s_iNamesBot[cls] = bot > 0 ? GetClientUserId(bot) : 0;
		if (bot > 0)
		{
			ChangeClientTeam(bot, 2);
			TF2_SetPlayerClass(bot, view_as<TFClassType>(cls));
			TF2_RespawnPlayer(bot);
		}
	}
	s_eNamesStep = NamesStep_Start;
	s_iNamesKind = 0;
	s_iNamesWait = 0;
	CreateTimer(NAMESTEST_TICK, Timer_NamesLiveTest, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

static int NamesLiveTest_Bot(int cls)
{
	int bot = GetClientOfUserId(s_iNamesBot[cls]);
	return bot > 0 && IsClientInGame(bot) && IsPlayerAlive(bot) ? bot : -1;
}

/** One text of the panel; Rafmod ends a list with an empty one. One that skin-hint.inc held back never reached the player. */
public Action NamesLiveTest_OnText(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	if (g_iSkinHintHeld != s_iNamesHeld)
	{
		s_iNamesHeld = g_iSkinHintHeld;
		return Plugin_Continue;
	}
	char text[256];
	msg.ReadByte();
	msg.ReadString(text, sizeof(text));
	bool named = StrContains(text, NAMESTEST_WORD, false) != -1;
	ReplaceString(text, sizeof(text), "\n", " / ");
	for (int i = 0; i < count; i++)
	{
		int client = players[i];
		if (text[0] == '\0')
		{
			s_bNamesEnd[client] = s_iNamesPages[client] > 0;
			continue;
		}
		s_iNamesPages[client]++;
		s_iNamesBad[client] += named ? 1 : 0;
		DataPack pack = new DataPack();
		pack.WriteString(s_sNamesWhat[client]);
		pack.WriteString(text);
		RequestFrame(Frame_NamesText, pack); // no console line inside a message
	}
	return Plugin_Continue;
}

public void Frame_NamesText(DataPack pack)
{
	char what[64], text[256];
	pack.Reset();
	pack.ReadString(what, sizeof(what));
	pack.ReadString(text, sizeof(text));
	delete pack;
	PrintToServer("[NAMES] TEXT %s: %s", what, text);
}

static void NamesLiveTest_Clear(int bot, const char[] fmt, any ...)
{
	VFormat(s_sNamesWhat[bot], sizeof(s_sNamesWhat[]), fmt, 3);
	s_iNamesPages[bot] = 0;
	s_iNamesBad[bot] = 0;
	s_bNamesEnd[bot] = false;
}

static void NamesLiveTest_Judge(int bot)
{
	TitanTest_Check(s_iNamesBad[bot] == 0, "%s: %d texts, none says %s", s_sNamesWhat[bot], s_iNamesPages[bot], NAMESTEST_WORD);
}

public Action Timer_NamesLiveTest(Handle timer)
{
	s_iNamesWait++;
	switch (s_eNamesStep)
	{
		case NamesStep_Start:
		{
			if (s_iNamesWait < 6)
			{
				return Plugin_Continue;
			}
			int found = 0;
			for (int cls = 1; cls <= 9; cls++)
			{
				found += NamesLiveTest_Bot(cls) != -1 ? 1 : 0;
			}
			if (!TitanTest_Equal(found, 9, "one live bot per class"))
			{
				return NamesLiveTest_Stop();
			}
			s_eNamesStep = NamesStep_Dress;
		}
		case NamesStep_Dress:
		{
			for (int cls = 1; cls <= 9; cls++)
			{
				int bot = NamesLiveTest_Bot(cls);
				if (bot != -1)
				{
					NamesLiveTest_Dress(bot, cls);
					NamesLiveTest_Slots(bot, cls);
					NamesLiveTest_Buy(bot, cls);
					NamesLiveTest_Clear(bot, "%s %s inspects itself", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls]);
					NamesLiveTest_Inspect(bot);
				}
			}
			s_iNamesWait = 0;
			s_eNamesStep = NamesStep_Self;
		}
		case NamesStep_Self, NamesStep_Mate:
		{
			bool all = true;
			for (int cls = 1; cls <= 9; cls++)
			{
				int bot = NamesLiveTest_Bot(cls);
				all = all && (bot == -1 || s_bNamesEnd[bot] || (s_iNamesPages[bot] == 0 && s_iNamesWait > 4));
			}
			if (!all && s_iNamesWait < NAMESTEST_WAIT)
			{
				return Plugin_Continue;
			}
			for (int cls = 1; cls <= 9; cls++)
			{
				int bot = NamesLiveTest_Bot(cls);
				if (!TitanTest_Check(bot != -1, "%s %s: still alive", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls]))
				{
					continue;
				}
				NamesLiveTest_Judge(bot);
				if (s_eNamesStep == NamesStep_Mate)
				{
					TitanTest_Check(s_iNamesPages[bot] > 0 && s_bNamesEnd[bot], "%s: the whole list came", s_sNamesWhat[bot]);
				}
				else
				{
					int other = NamesLiveTest_Bot(cls % 9 + 1);
					NamesLiveTest_Clear(bot, "%s %s seen by %s", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls % 9 + 1], g_sClassNames[cls]);
					TitanTest_Check(other != -1 && NamesLiveTest_InspectOther(bot, other), "%s: aims at it", s_sNamesWhat[bot]);
				}
			}
			s_iNamesWait = 0;
			if (s_eNamesStep == NamesStep_Self)
			{
				s_eNamesStep = NamesStep_Mate;
				return Plugin_Continue;
			}
			for (int cls = 1; cls <= 9; cls++)
			{
				int bot = NamesLiveTest_Bot(cls);
				if (bot != -1)
				{
					SkinLiveTest_Pick(bot, "");
				}
			}
			s_eNamesStep = ++s_iNamesKind < sizeof(g_sStatueSkin) ? NamesStep_Dress : NamesStep_Bow;
		}
		case NamesStep_Bow:
		{
			for (int i = 0; i < sizeof(s_iNamesBows); i++)
			{
				NamesLiveTest_Bow(s_iNamesBows[i]);
			}
			return NamesLiveTest_Stop();
		}
	}
	return Plugin_Continue;
}

static Action NamesLiveTest_Stop()
{
	for (int cls = 1; cls <= 9; cls++)
	{
		int bot = GetClientOfUserId(s_iNamesBot[cls]);
		if (bot > 0)
		{
			KickClient(bot);
		}
	}
	TitanTest_End();
	return Plugin_Stop;
}

/** The skin with every weapon held once, so all covers a player can get are there; bots get no first person covers, so those are made here. */
static void NamesLiveTest_Dress(int bot, int cls)
{
	SetEntProp(bot, Prop_Data, "m_takedamage", 0);
	SetEntProp(bot, Prop_Send, "m_nCurrency", 30000);
	SkinStatue_TestHat(bot);
	SkinLiveTest_Pick(bot, g_sStatueSkin[s_iNamesKind]);
	for (int slot = 2; slot >= 0; slot--)
	{
		int weapon = GetPlayerWeaponSlot(bot, slot);
		if (!Titan_IsValidEnt(weapon))
		{
			continue;
		}
		char classname[64];
		GetEntityClassname(weapon, classname, sizeof(classname));
		FakeClientCommand(bot, "use %s", classname);
		if (s_iNamesKind == STATUE_ICE)
		{
			continue;
		}
		SkinWeapons_Cover(bot);
		int shown = 0;
		int look = SkinWeapons_Look(weapon, SkinWeapons_Model(weapon), shown, s_iNamesKind);
		look = look == -1 ? -1 : SkinWeapons_First(look, s_iNamesKind);
		if (look != -1 && !SkinCopy_Owns(bot, EntRefToEntIndex(g_iWeaponView[bot][look])))
		{
			int copy = SkinCopy_Make(bot, weapon, shown, s_iNamesKind, SKIN_WEAPON_ENDS, SKIN_COPY_VIEW | s_iLookFlags[look], s_iLookItem[look]);
			g_iWeaponView[bot][look] = copy == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(copy);
		}
	}
	int covers = 0;
	static const char kinds[][] = { "tf_wearable", "tf_wearable_vm" };
	for (int i = 0; i < sizeof(kinds); i++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, kinds[i])) != -1)
		{
			if (!SkinCopy_Owns(bot, entity))
			{
				continue;
			}
			covers++;
			char model[PLATFORM_MAX_PATH];
			int index = GetEntProp(entity, Prop_Send, "m_nModelIndexOverrides", _, 0);
			index = index != 0 ? index : GetEntProp(entity, Prop_Send, "m_nModelIndex");
			ReadStringTable(FindStringTable("modelprecache"), index, model, sizeof(model));
			int color[4];
			GetEntityRenderColor(entity, color[0], color[1], color[2], color[3]);
			int attrs[20];
			PrintToServer("[NAMES] LOOK %s %s %s: item %d, model %s, team %d, skin body %d, colour %d %d %d %d, mode %d, attributes %d, effects %d, on it %d",
				g_sStatueSkin[s_iNamesKind], g_sClassNames[cls], kinds[i], GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"), model,
				GetEntProp(entity, Prop_Send, "m_iTeamNum"), GetEntProp(entity, Prop_Send, "m_nBody"), color[0], color[1], color[2], color[3],
				GetEntityRenderMode(entity), TF2Attrib_ListDefIndices(entity, attrs), GetEntProp(entity, Prop_Send, "m_fEffects"),
				GetEntPropEnt(entity, Prop_Send, "moveparent") > 0);
		}
	}
	char weaponLook[192];
	bool armed = SkinWeapons_Shows(bot, s_iNamesKind, weaponLook, sizeof(weaponLook));
	TitanTest_Check(armed, "%s %s: the weapon looks as chosen: %s", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls], weaponLook);
	PrintToServer("[NAMES] BODY %s %s: %d", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls], GetEntProp(bot, Prop_Send, "m_nBody"));
	TitanTest_Check(covers > 0 || s_iNamesKind == STATUE_ICE, "%s %s: %d covers on it", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls], covers);
}

/** What TF2 and Rafmod take for the item in each slot that has upgrades: never a cover. */
static void NamesLiveTest_Slots(int bot, int cls)
{
	for (int i = 0; i < sizeof(s_iNamesSlots); i++)
	{
		int entity = SDKCall(s_hNamesSlot, bot, s_iNamesSlots[i], false);
		if (entity > MaxClients)
		{
			char classname[64];
			GetEntityClassname(entity, classname, sizeof(classname));
			TitanTest_Check(!SkinCopy_Owns(bot, entity), "%s %s: slot %d holds its own item, not a cover: %s, item %d", g_sStatueSkin[s_iNamesKind],
				g_sClassNames[cls], s_iNamesSlots[i], classname, GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"));
		}
	}
}

/** One order for each slot, the way of a real click. Rafmod lists the item of the slot, whether TF2 sold it or not. */
static void NamesLiveTest_Buy(int bot, int cls)
{
	for (int i = -1; i < sizeof(s_iNamesSlots); i++)
	{
		int slot = i == -1 ? -1 : s_iNamesSlots[i];
		NamesLiveTest_Clear(bot, "%s %s buys for slot %d", g_sStatueSkin[s_iNamesKind], g_sClassNames[cls], slot);
		NamesLiveTest_Order(bot, slot);
		NamesLiveTest_Judge(bot);
	}
}

static void NamesLiveTest_Order(int bot, int slot)
{
	SetEntProp(bot, Prop_Send, "m_bInUpgradeZone", 1);
	KeyValues kv = new KeyValues("MvM_UpgradesBegin");
	FakeClientCommandKeyValues(bot, kv);
	delete kv;
	kv = new KeyValues("MVM_Upgrade");
	kv.JumpToKey("upgrade", true);
	kv.SetNum("itemslot", slot);
	kv.SetNum("upgrade", 0);
	kv.SetNum("count", 1);
	kv.Rewind();
	FakeClientCommandKeyValues(bot, kv);
	delete kv;
	kv = new KeyValues("MvM_UpgradesDone");
	FakeClientCommandKeyValues(bot, kv);
	delete kv;
	SetEntProp(bot, Prop_Send, "m_bInUpgradeZone", 0);
}

/** What the inspect key runs. With a list open it only closes that, so it is pressed again. */
static void NamesLiveTest_Inspect(int bot)
{
	SDKCall(s_hNamesInspect, bot);
	if (s_iNamesPages[bot] == 0)
	{
		SDKCall(s_hNamesInspect, bot);
	}
}

public bool NamesLiveTest_NotSelf(int entity, int mask, int self)
{
	return entity != self;
}

/** From a free spot around `other`, back again after. */
static bool NamesLiveTest_InspectOther(int bot, int other)
{
	float home[3], at[3], spot[3], eye[3], aim[3], look[3];
	GetClientAbsOrigin(bot, home);
	GetClientAbsOrigin(other, at);
	bool hit = false;
	for (int i = 0; i < 24 && !hit; i++)
	{
		float turn = float(i % 8) * 0.785398, far = 60.0 + 40.0 * float(i / 8);
		spot = at;
		spot[0] += Cosine(turn) * far;
		spot[1] += Sine(turn) * far;
		eye = spot;
		eye[2] += 60.0;
		aim = at;
		aim[2] += 45.0;
		SubtractVectors(aim, eye, look);
		GetVectorAngles(look, look);
		TeleportEntity(bot, spot, look, NULL_VECTOR);
		GetClientEyePosition(bot, eye);
		GetClientEyeAngles(bot, look);
		TR_TraceRayFilter(eye, look, MASK_SOLID, RayType_Infinite, NamesLiveTest_NotSelf, bot);
		hit = TR_GetEntityIndex() == other;
	}
	if (hit)
	{
		NamesLiveTest_Inspect(bot);
	}
	TeleportEntity(bot, home, NULL_VECTOR, NULL_VECTOR);
	return hit;
}

/** A new bow of the Golden skin, while it is out as a Golden Wrench and after. */
static void NamesLiveTest_Bow(int item)
{
	int bot = NamesLiveTest_Bot(view_as<int>(TFClass_Sniper)), mate = NamesLiveTest_Bot(view_as<int>(TFClass_Medic));
	if (!TitanTest_Check(bot != -1 && mate != -1, "bow %d: a Sniper and a Medic are there", item))
	{
		return;
	}
	TF2_RemoveWeaponSlot(bot, 0);
	Handle spec = TF2Items_CreateItem(OVERRIDE_ALL | FORCE_GENERATION);
	char name[] = "tf_weapon_compound_bow";
	TF2Items_SetClassname(spec, name);
	TF2Items_SetItemIndex(spec, item);
	TF2Items_SetQuality(spec, 6);
	TF2Items_SetLevel(spec, 1);
	int bow = TF2Items_GiveNamedItem(bot, spec);
	delete spec;
	if (!TitanTest_Check(bow > MaxClients, "bow %d: made", item))
	{
		return;
	}
	EquipPlayerWeapon(bot, bow);
	SetEntPropEnt(bot, Prop_Send, "m_hActiveWeapon", bow);
	SkinBow_Dress(bot, bow);
	TitanTest_Equal(GetEntProp(bow, Prop_Send, "m_iItemDefinitionIndex"), 169, "bow %d: out as the gold item", item);
	int held;
	for (int slot = -1; slot < 1; slot++)
	{
		held = g_iSkinHintHeld;
		NamesLiveTest_Clear(bot, "bow %d as gold, buys for slot %d", item, slot);
		NamesLiveTest_Order(bot, slot);
		TitanTest_Check(g_iSkinHintHeld > held, "bow %d: the name was held back after an order for slot %d", item, slot);
		NamesLiveTest_Judge(bot);
	}
	held = g_iSkinHintHeld;
	NamesLiveTest_Clear(bot, "bow %d as gold, inspects itself", item);
	NamesLiveTest_Inspect(bot);
	TitanTest_Check(g_iSkinHintHeld > held, "bow %d: the name was held back on inspect", item);
	NamesLiveTest_Judge(bot);
	NamesLiveTest_Clear(mate, "bow %d as gold, seen by a teammate", item);
	TitanTest_Check(NamesLiveTest_InspectOther(mate, bot) && s_iNamesPages[mate] > 0, "bow %d: a teammate gets its list", item);
	NamesLiveTest_Judge(mate);
	SkinBow_Back(bot);
	TitanTest_Equal(GetEntProp(bow, Prop_Send, "m_iItemDefinitionIndex"), item, "bow %d: a bow again", item);
}
