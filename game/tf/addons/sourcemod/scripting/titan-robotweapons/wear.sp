// titan-robotweapons: how the custom weapons in a player's hands wear down
// (hold.sp has the robot weapon they took, loadout.sp the ones of their Titan
// loadout, copies.sp the wear the inventory saves, #1599), and their name on the
// screen. A shot or a hit costs 1 durability (at most one per ROBOTHOLD_USE_GAP
// seconds, so a minigun or flamethrower does not burn through it), and holding it
// out costs 1 every ROBOTHOLD_ACTIVE_SECONDS. A switch to one writes its name with
// the durability left (#1661, titan/weapon-name); chat warns at 25% and 10%. At
// zero it breaks. A Legend's weapon from the loadout (maxDurability 0) never wears.

#define ROBOTHOLD_USE_GAP         0.25
#define ROBOTHOLD_ACTIVE_SECONDS  5
/** The server log gets a player's switch to a custom weapon at most this often. */
#define ROBOTHOLD_NAME_LOG        120.0

static float s_fLastUse[MAXPLAYERS + 1];
static int s_iActiveSeconds[MAXPLAYERS + 1];
/* When the log may have the next switch of this player. */
static float s_fNameLog[MAXPLAYERS + 1];

void Hold_WearStart()
{
	CreateTimer(1.0, Timer_RobotHoldSecond, _, TIMER_REPEAT);
}

/** The player just took the weapon: the time held out counts from now. */
void Hold_StartWear(int client)
{
	s_iActiveSeconds[client] = 0;
}

/** The player's custom weapon `which` (RobotWeapons_Which) wears by `amount`. */
static void Wear_By(int client, int which, int amount)
{
	if (which >= ROBOTWEAPON_HELD)
	{
		Wear_Item(client, g_Held[TitanFound_At(client, which - ROBOTWEAPON_HELD)], amount);
	}
	else
	{
		Wear_Item(client, g_Given[client * ROBOTLOADOUT_SLOTS + which], amount);
	}
}

/** The weapon wears by `amount`; it breaks at zero. */
static void Wear_Item(int client, RobotWeaponItem item, int amount)
{
	if (item.maxDurability <= 0 || item.durability <= 0)
	{
		return; // it never wears, or it breaks in the next frame
	}
	int before = RobotWeapon_Percent(item.durability, item.maxDurability);
	item.durability = Copies_Wear(client, item, amount);
	if (item.durability <= 0)
	{
		// Not now: a shot or a hit can be what wore it out, and TF2 is still
		// firing the weapon. Taking it away mid-shot leaves it with no owner,
		// and the server crashes in CTFWeaponBase::GetSpreadAngles.
		item.durability = 0;
		RequestFrame(Hold_BreakFrame, GetClientUserId(client));
		return;
	}
	int after = RobotWeapon_Percent(item.durability, item.maxDurability);
	int warning = RobotWeapon_WarningCrossed(before, after);
	if (warning != 0)
	{
		char painted[TITAN_PAINTED_BYTES];
		TitanRarity_Paint(item.rarity, item.title, painted, sizeof(painted));
		Titan_PrintPlain(client, "%s is at \x07FF6060%d%%\x01 durability%s%s", painted, after,
			warning == ROBOTWEAPON_WARN_CRITICAL ? " and about to break!" : ".",
			Copies_IsSaved(client, item.copy) ? " When it breaks, it stays in your Titan inventory as Broken and can't be used." : "");
	}
	if (after != before && Wear_IsOut(client, item))
	{
		char label[ROBOTWEAPON_LABEL_BYTES];
		RobotWeapon_Label(item.title, item.durability, item.maxDurability, label, sizeof(label));
		TitanWeaponName_Update(client, item.rarity, label);
	}
}

/** Use (a shot or a hit) wears the weapon, at most once per ROBOTHOLD_USE_GAP. */
static void Wear_Use(int client, int which)
{
	float now = GetGameTime();
	if (now - s_fLastUse[client] >= ROBOTHOLD_USE_GAP)
	{
		s_fLastUse[client] = now;
		Wear_By(client, which, 1);
	}
}

/** The frame after the last use: the shot is over, so the weapon can go. */
public void Hold_BreakFrame(any userId)
{
	int client = GetClientOfUserId(userId);
	if (!RobotWeapons_IsHuman(client))
	{
		return;
	}
	for (int slot = 0; slot < TITAN_FOUND_SLOTS; slot++)
	{
		if (Hold_IsBreaking(client, slot))
		{
			Hold_Break(client, slot);
		}
	}
	Loadout_BreakWorn(client);
}

public Action TF2_CalcIsAttackCritical(int client, int weapon, char[] weaponname, bool &result)
{
	int which = RobotWeapons_Which(client, weapon);
	if (which != -1)
	{
		Wear_Use(client, which);
	}
	return Plugin_Continue;
}

public void Hold_OnPlayerHurt(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	int which = attacker == GetClientOfUserId(event.GetInt("userid")) ? -1 : RobotWeapons_Out(attacker);
	if (which != -1)
	{
		Wear_Use(attacker, which);
	}
}

/** Holding it out wears it too: 1 every ROBOTHOLD_ACTIVE_SECONDS. */
public Action Timer_RobotHoldSecond(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		RobotWeaponItem item;
		int which = Wear_Out(client, item);
		if (which != -1 && ++s_iActiveSeconds[client] >= ROBOTHOLD_ACTIVE_SECONDS)
		{
			s_iActiveSeconds[client] = 0;
			Wear_By(client, which, 1);
		}
	}
	return Plugin_Continue;
}

/** The custom weapon in the player's hands when it is one that wears (RobotWeapons_Which), else -1. */
static int Wear_Out(int client, RobotWeaponItem item)
{
	int which = RobotWeapons_Out(client);
	return which != -1 && RobotWeapons_Get(client, which, item) != -1 && item.maxDurability > 0 ? which : -1;
}

/** `item` (a record in g_Held or g_Given) is the weapon in the player's hands now. */
static bool Wear_IsOut(int client, const RobotWeaponItem item)
{
	RobotWeaponItem out;
	return Wear_Out(client, out) != -1 && out.slot == item.slot && out.defindex == item.defindex;
}

/**
 * The player switched weapons (equip.sp): the name of a custom one with its wear
 * is on the screen for a moment, and the name of the last one goes.
 */
void Wear_ShowName(int client)
{
	RobotWeaponItem item;
	int which = RobotWeapons_Out(client);
	if (which == -1 || RobotWeapons_Get(client, which, item) == -1)
	{
		TitanWeaponName_Hide(client);
		return;
	}
	char label[ROBOTWEAPON_LABEL_BYTES];
	RobotWeapon_Label(item.title, item.durability, item.maxDurability, label, sizeof(label));
	TitanWeaponName_Show(client, item.rarity, label);
	float now = GetGameTime();
	if (now >= s_fNameLog[client] || s_fNameLog[client] - now > ROBOTHOLD_NAME_LOG) // a new map starts at 0 again
	{
		s_fNameLog[client] = now + ROBOTHOLD_NAME_LOG;
		LogMessage("robot weapon in hands of \"%L\": %s", client, label);
	}
}
