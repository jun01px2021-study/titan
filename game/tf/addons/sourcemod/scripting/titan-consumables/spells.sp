// titan-consumables: the Halloween spells (titantf/titan#1681). TF2's own
// cosmetic spells as items: one use, then on until the player has been on none
// of our servers for ten minutes. The backend holds what is on (player section
// `spells`, one spell of a kind); this file shows it. Nothing is downloaded and
// no holiday is turned on: the attributes in <titan/spells> show while TF2's
// Halloween or full moon holiday is active, else the item is refused unspent.
//
// A use: the rules here, a question when another spell of its kind is on, then
// the effect goes on and is read back from the game. Only then is
// `store.consume` sent, and a refusal takes the effect off again. The unit is
// therefore never spent on a spell that did not go on, and a refused one shows
// only until the answer.
//
// Upkeep: the attributes are put back after every spawn and resupply, on a class
// change (class spells) and when another plugin overwrote them (the free
// !footprints setting, #1494, sets its own value at each spawn: a spell wins).
//
// Log lines in logs/titan-consumables.log: "use path=wait", "spell on",
// "spell on path=session" (after a map change, a reconnect or a server switch),
// "spell off reason=refused" and "refuse ... reason=spell_not_on".

#define SPELLS_CHECK_SECONDS 5.0
/** After titan-cosmetics put the free footprints on, one frame after the spawn. */
#define SPELLS_SPAWN_DELAY 0.2
/** A `spells` section that was read before the use must not take the new spell off. */
#define SPELLS_SECTION_WAIT 30.0
#define SPELLS_MENU_SECONDS 30

/** The spell that is on per kind (attribute and class), as its index + 1; 0 = none. */
static int s_iOn[MAXPLAYERS + 1][TITAN_SPELL_ATTRIBUTES][TITAN_SPELL_CLASSES];
/** The value this plugin set per attribute, and if it did. */
static float s_flSet[MAXPLAYERS + 1][TITAN_SPELL_ATTRIBUTES];
static bool s_bSet[MAXPLAYERS + 1][TITAN_SPELL_ATTRIBUTES];
/** A use that waits for its answer: the spell + 1 and the one it replaced + 1. */
static int s_iTrying[MAXPLAYERS + 1];
static int s_iBefore[MAXPLAYERS + 1];
static float s_flApplied[MAXPLAYERS + 1];

void Spells_Init()
{
	SpellPaint_Init();
	CreateTimer(SPELLS_CHECK_SECONDS, Timer_SpellsCheck, _, TIMER_REPEAT);
}

void Spells_ResetClient(int client)
{
	for (int attribute = 0; attribute < TITAN_SPELL_ATTRIBUTES; attribute++)
	{
		for (int class = 0; class < TITAN_SPELL_CLASSES; class++)
		{
			s_iOn[client][attribute][class] = 0;
		}
		s_bSet[client][attribute] = false;
	}
	s_iTrying[client] = 0;
	s_iBefore[client] = 0;
	s_flApplied[client] = 0.0;
	SpellPaint_ResetClient(client);
}

/** Plugin unload: the attributes on the players go; the next load reads the section again. */
void Spells_RemoveAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client))
		{
			for (int attribute = 0; attribute < TITAN_SPELL_ATTRIBUTES; attribute++)
			{
				Spells_Unset(client, attribute);
			}
		}
	}
}

/** TF2 draws the spell effects only while this holiday is active on the server. */
static bool Spells_HolidayActive()
{
	return TF2_IsHolidayActive(TFHoliday_HalloweenOrFullMoon);
}

static int Spells_Current(int client, int spell)
{
	return s_iOn[client][TitanSpell_Attribute(spell)][view_as<int>(TitanSpell_Class(spell))] - 1;
}

/** `now` takes the place of the spell of `kindOf`'s kind; -1 = none. */
static void Spells_SetCurrent(int client, int kindOf, int now)
{
	s_iOn[client][TitanSpell_Attribute(kindOf)][view_as<int>(TitanSpell_Class(kindOf))] = now + 1;
}

/** The spell to show for an attribute on the player's class, -1 when there is none. */
int Spells_Wanted(int client, int attribute)
{
	int class = view_as<int>(TF2_GetPlayerClass(client));
	int own = class > 0 && class < TITAN_SPELL_CLASSES ? s_iOn[client][attribute][class] : 0;
	return (own != 0 ? own : s_iOn[client][attribute][0]) - 1;
}

/** Is the attribute on this entity, with this value? */
bool Spells_Has(int entity, int attribute, float value)
{
	char name[64];
	TitanSpell_AttributeName(attribute, name, sizeof(name));
	Address found = TF2Attrib_GetByName(entity, name);
	return found != Address_Null && TF2Attrib_GetValue(found) == value;
}

/** The green flames: a flamethrower reads the attribute only when it is drawn, so set what it read as well. */
static void Spells_SetFlames(int client, bool on)
{
	int weapon = GetPlayerWeaponSlot(client, 0);
	if (weapon > MaxClients && HasEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell")
		&& (GetEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell") != 0) != on)
	{
		SetEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell", on ? 1 : 0);
	}
}

/** Take off what this plugin set, unless another plugin has put its own value there since. */
static void Spells_Unset(int client, int attribute)
{
	if (!s_bSet[client][attribute])
	{
		return;
	}
	s_bSet[client][attribute] = false;
	if (g_bAttrib && Spells_Has(client, attribute, s_flSet[client][attribute]))
	{
		char name[64];
		TitanSpell_AttributeName(attribute, name, sizeof(name));
		TF2Attrib_RemoveByName(client, name);
		if (attribute == TitanSpell_Flames)
		{
			Spells_SetFlames(client, false);
		}
	}
}

/** Make the player's attributes match the spells that are on (every kind but the paint). */
static void Spells_Sync(int client)
{
	if (!g_bAttrib || !Cons_IsHuman(client) || GetClientTeam(client) < 2)
	{
		return;
	}
	char name[64];
	for (int attribute = TitanSpell_Footprints; attribute < TITAN_SPELL_ATTRIBUTES; attribute++)
	{
		int spell = Spells_Wanted(client, attribute);
		if (spell == -1)
		{
			Spells_Unset(client, attribute);
			continue;
		}
		float value = TitanSpell_Value(spell);
		if (!Spells_Has(client, attribute, value))
		{
			TitanSpell_AttributeName(attribute, name, sizeof(name));
			TF2Attrib_SetByName(client, name, value);
		}
		s_bSet[client][attribute] = true;
		s_flSet[client][attribute] = value;
		if (attribute == TitanSpell_Flames)
		{
			Spells_SetFlames(client, true);
		}
	}
}

/** Read back from the game: is this spell on the player now? */
static bool Spells_IsShown(int client, int spell)
{
	int attribute = TitanSpell_Attribute(spell);
	return attribute == TitanSpell_Paint ? SpellPaint_IsShown(client, spell)
		: Spells_Has(client, attribute, TitanSpell_Value(spell));
}

/** Refusals before the consume: the spell is not spent. */
bool Spells_CheckUsable(int client, int spell)
{
	char name[48];
	TitanSpell_Name(spell, name, sizeof(name));
	TFClassType class = TitanSpell_Class(spell);
	if (!Spells_HolidayActive())
	{
		Titan_PrintPlain(client, "\x07FF4040TF2's spell effects are off on this map, so %s would not show. The item was not consumed.", name);
	}
	else if (Spells_Current(client, spell) == spell)
	{
		Titan_PrintPlain(client, "\x07FF4040%s is already on. It stays on until you leave our servers. The item was not consumed.", name);
	}
	else if (!IsPlayerAlive(client) || GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use a spell. The item was not consumed.");
	}
	else if (!TitanSpell_WorksOn(spell, TF2_GetPlayerClass(client)))
	{
		static const char titles[][] = { "", "Scout", "Sniper", "Soldier", "Demoman", "Medic", "Heavy", "Pyro", "Spy", "Engineer" };
		Titan_PrintPlain(client, "\x07FF4040%s works on the %s only. Use it as that class. The item was not consumed.", name, titles[view_as<int>(class)]);
	}
	else if (TitanSpell_Attribute(spell) == TitanSpell_Flames && !Spells_HoldsFlamethrower(client))
	{
		Titan_PrintPlain(client, "\x07FF4040%s needs a flamethrower. Equip one first. The item was not consumed.", name);
	}
	else
	{
		return TitanSpell_Attribute(spell) != TitanSpell_Paint || SpellPaint_CheckUsable(client);
	}
	return false;
}

static bool Spells_HoldsFlamethrower(int client)
{
	int weapon = GetPlayerWeaponSlot(client, 0);
	return weapon > MaxClients && HasEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell");
}

/** A spell from a slot: asks first when it would replace another one. */
void Spells_Use(int client, int slot, int spell)
{
	int current = Spells_Current(client, spell);
	if (current == -1)
	{
		Spells_Cast(client, slot, spell);
		return;
	}
	char name[48], old[48], info[16];
	TitanSpell_Name(spell, name, sizeof(name));
	TitanSpell_Name(current, old, sizeof(old));
	Menu menu = new Menu(Spells_MenuHandler);
	Titan_MenuTitle(menu, "%s is on.\n \nReplace it with %s?\n \nYou do not get %s back.", old, name, old);
	Format(info, sizeof(info), "%d|%d", slot, spell);
	menu.AddItem(info, "Replace it");
	menu.AddItem("", "Keep it");
	menu.ExitButton = false;
	menu.Display(client, SPELLS_MENU_SECONDS);
}

public int Spells_MenuHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[16], fn[48];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		if (sep == -1)
		{
			Titan_PrintPlain(client, "Your spell stays on. The item was not consumed.");
			return 0;
		}
		int slot = StringToInt(info);
		int spell = StringToInt(info[sep + 1]);
		TitanSpell_Function(spell, fn, sizeof(fn));
		if (Slots_StillUsable(client, slot, fn))
		{
			Spells_Cast(client, slot, spell);
		}
	}
	else if (action == MenuAction_Cancel)
	{
		if (param != MenuCancel_Disconnected && Cons_IsHuman(client))
		{
			Titan_PrintPlain(client, "Your spell stays on. The item was not consumed.");
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Put the spell on, read it back, then send the consume. */
static void Spells_Cast(int client, int slot, int spell)
{
	int before = Spells_Current(client, spell);
	char choice[12];
	strcopy(choice, sizeof(choice), before == -1 ? "" : SPELLS_REPLACE);
	if (!g_bApi || !TitanAPI_IsOnline() || Slots_IsWaiting(client))
	{
		Slots_Emit(client, slot, 0, choice); // it refuses and says why
		return;
	}
	s_iTrying[client] = spell + 1;
	s_iBefore[client] = before + 1;
	Spells_SetCurrent(client, spell, spell);
	Spells_Show(client, spell);
	if (!Spells_IsShown(client, spell))
	{
		Spells_TakeBack(client);
		char fn[48];
		TitanSpell_Function(spell, fn, sizeof(fn));
		Cons_Refuse(client, fn, true, "spell_not_on", "The spell could not be put on you. The item was not consumed.");
		return;
	}
	Slots_Emit(client, slot, 0, choice);
	if (!Slots_IsWaiting(client))
	{
		Spells_TakeBack(client); // not queued: Slots_Emit told the player
	}
}

static void Spells_Show(int client, int spell)
{
	if (TitanSpell_Attribute(spell) == TitanSpell_Paint)
	{
		SpellPaint_Refresh(client, true);
	}
	else
	{
		Spells_Sync(client);
	}
}

/** The use did not happen: its spell goes and the one before it comes back. */
static void Spells_TakeBack(int client)
{
	int spell = s_iTrying[client] - 1;
	if (spell == -1)
	{
		return;
	}
	Spells_SetCurrent(client, spell, s_iBefore[client] - 1);
	s_iTrying[client] = 0;
	s_iBefore[client] = 0;
	Spells_Show(client, spell);
}

/** Applied consume. False = refund: only a consume this plugin lost (a reload) where spells cannot show. */
bool Spells_Apply(int client, int spell)
{
	if (s_iTrying[client] != spell + 1 && (!g_bAttrib || !Spells_HolidayActive()))
	{
		return false;
	}
	s_iTrying[client] = 0;
	s_iBefore[client] = 0;
	s_flApplied[client] = GetEngineTime();
	Spells_SetCurrent(client, spell, spell);
	Spells_Show(client, spell);
	char fn[48], name[48];
	TitanSpell_Function(spell, fn, sizeof(fn));
	TitanSpell_Name(spell, name, sizeof(name));
	Cons_Log(client, fn, "spell on");
	Titan_PrintToChat(client, "%s is on. It stays through deaths, map changes and server switches, until you have left our servers for 10 minutes.", name);
	return true;
}

/** The consume was refused, expired or never reached the service: the spell comes off again. */
void Spells_OnRefused(int client, const char[] fn, const char[] code)
{
	int spell = TitanSpell_Index(fn);
	if (spell == -1)
	{
		return;
	}
	if (s_iTrying[client] == spell + 1)
	{
		Spells_TakeBack(client);
		Cons_Log(client, fn, "spell off reason=refused");
	}
	if (StrContains(code, "SPELL_") == 0)
	{
		TitanAPI_RefreshPlayer(client, "spells"); // another spell is on than this server knew
	}
}

/** The server's own refusals. False = not one of them. */
bool Spells_ShowFailure(int client, const char[] code)
{
	if (StrEqual(code, "SPELL_ACTIVE"))
	{
		Titan_PrintPlain(client, "\x07FF4040This spell is already on. The item was not consumed.");
	}
	else if (StrEqual(code, "SPELL_REPLACE"))
	{
		Titan_PrintPlain(client, "\x07FF4040Another spell of this kind is on. Use the item again to replace it. The item was not consumed.");
	}
	else
	{
		return false;
	}
	return true;
}

/** Live data only: the spells that are on for the player's session (`spells.items.<i>.function`). */
void Spells_Load(int client)
{
	int count = 0;
	if (!g_bApi || !Cons_IsHuman(client) || !TitanAPI_GetInt(client, "spells.items.length", count))
	{
		return; // an older API has no such section
	}
	int listed[TITAN_SPELL_ATTRIBUTES][TITAN_SPELL_CLASSES];
	char path[48], fn[48];
	for (int i = 0; i < count && i < TITAN_SPELL_COUNT; i++)
	{
		FormatEx(path, sizeof(path), "spells.items.%d.function", i);
		if (TitanAPI_GetString(client, path, fn, sizeof(fn)))
		{
			int spell = TitanSpell_Index(fn);
			if (spell != -1)
			{
				listed[TitanSpell_Attribute(spell)][view_as<int>(TitanSpell_Class(spell))] = spell + 1;
			}
		}
	}
	bool recent = s_flApplied[client] > 0.0 && GetEngineTime() - s_flApplied[client] < SPELLS_SECTION_WAIT;
	bool changed;
	for (int attribute = 0; attribute < TITAN_SPELL_ATTRIBUTES; attribute++)
	{
		for (int class = 0; class < TITAN_SPELL_CLASSES; class++)
		{
			int on = s_iOn[client][attribute][class];
			if (listed[attribute][class] == on || (on != 0 && (recent || on == s_iTrying[client])))
			{
				continue;
			}
			s_iOn[client][attribute][class] = listed[attribute][class];
			changed = true;
			if (listed[attribute][class] != 0)
			{
				TitanSpell_Function(listed[attribute][class] - 1, fn, sizeof(fn));
				Cons_Log(client, fn, "spell on path=session");
			}
		}
	}
	if (changed)
	{
		Spells_Sync(client);
		SpellPaint_Refresh(client, false);
	}
}

/** post_inventory_application: every spawn, resupply and class change. */
void Spells_OnInventory(int client)
{
	SpellPaint_OnInventory(client);
	CreateTimer(SPELLS_SPAWN_DELAY, Timer_SpellsSpawn, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_SpellsSpawn(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (Cons_IsHuman(client) && IsPlayerAlive(client))
	{
		Spells_Sync(client);
		SpellPaint_Refresh(client, false);
	}
	return Plugin_Stop;
}

public Action Timer_SpellsCheck(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client) && IsPlayerAlive(client))
		{
			Spells_Sync(client);
		}
	}
	return Plugin_Continue;
}
