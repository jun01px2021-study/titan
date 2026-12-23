// titan-legends: the name of a legend's signature weapon, in the colour of its
// rarity (#1656). Chat tells the players who can take one that it dropped or
// vanished (weapon-drop.sp), and a holder sees its name on the screen when they
// switch to it (#1661, titan/weapon-name).

#include <titan/weapon-name>

void WeaponNames_Start()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			WeaponNames_OnPutInServer(client);
		}
	}
}

void WeaponNames_OnPutInServer(int client)
{
	if (!IsFakeClient(client))
	{
		SDKHook(client, SDKHook_WeaponSwitchPost, WeaponNames_OnSwitch);
	}
}

public void WeaponNames_OnSwitch(int client, int weapon)
{
	if (WeaponHold_IsHolder(client))
	{
		RequestFrame(WeaponNames_Frame, GetClientUserId(client));
	}
}

/** The frame after a switch: the weapon is in the hands then. */
public void WeaponNames_Frame(any userId)
{
	int client = GetClientOfUserId(userId);
	if (!WeaponHold_IsHolder(client))
	{
		return;
	}
	WeaponHold_CarryPowers(client, false);
	LegendWeaponItem item;
	if (WeaponHold_Out(client, item))
	{
		TitanWeaponName_Show(client, item.rarity, item.title);
	}
	else
	{
		TitanWeaponName_Hide(client);
	}
}

/** Chat tells the players who can take drop `i`, a legend's or the one `dropper` let go of (0 = a legend's). */
void WeaponNames_Dropped(int i, const LegendWeaponItem item, int dropper)
{
	char className[16], name[TITAN_CHAT_NAME_BYTES], painted[TITAN_PAINTED_BYTES];
	LegendWeapon_ClassName(item.classType, className, sizeof(className));
	TitanRarity_Paint(item.rarity, item.title, painted, sizeof(painted));
	if (dropper != 0)
	{
		TitanChat_StyledName(dropper, name, sizeof(name), "\x05");
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (client == dropper || !IsClientInGame(client) || !WeaponDrop_CanTake(i, client))
		{
			continue;
		}
		if (dropper == 0)
		{
			Titan_PrintPlain(client, "%s dropped! The first \x05%s\x01 to pick it up (H key) fights with the very stats it had on the Legend.",
				painted, className);
			continue;
		}
		Titan_PrintNamed(client, "\x01%s\x01 dropped %s. The first \x05%s\x01 to pick it up (H key) has it.", name, painted, className);
	}
}

/** Nobody took drop `i`: the players who could are told. */
void WeaponNames_Vanished(int i, const LegendWeaponItem item)
{
	char painted[TITAN_PAINTED_BYTES];
	TitanRarity_Paint(item.rarity, item.title, painted, sizeof(painted));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && TitanGround_Sees(i, client))
		{
			Titan_PrintPlain(client, "%s vanished.", painted);
		}
	}
}
