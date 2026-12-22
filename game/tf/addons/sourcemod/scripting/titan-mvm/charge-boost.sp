// titan-mvm: the fire rate and move speed of a charged robot (#883, charge.sp). Needs
// tf2attributes (optional): without it Charge_Boost and Charge_Unboost do nothing.

#undef REQUIRE_PLUGIN
#include <tf2attributes>
#define REQUIRE_PLUGIN

#define CHARGE_ATTR_FIRE_RATE 6     // "fire rate bonus" (lower fires faster)
#define CHARGE_ATTR_MOVE_SPEED 107  // "move speed bonus"
#define CHARGE_WEAPON_SLOTS 3

static float g_fChargeSpeed[MAXPLAYERS + 1];
static int g_iChargeWeapon[MAXPLAYERS + 1][CHARGE_WEAPON_SLOTS];

/** Only the state: on a map change the entities are gone already. */
void Charge_ForgetBoost(int client)
{
	g_fChargeSpeed[client] = 1.0;
	for (int slot = 0; slot < CHARGE_WEAPON_SLOTS; slot++)
	{
		g_iChargeWeapon[client][slot] = INVALID_ENT_REFERENCE;
	}
}

static bool Charge_HasAttributes()
{
	return GetFeatureStatus(FeatureType_Native, "TF2Attrib_SetByDefIndex") == FeatureStatus_Available;
}

/** A runtime attribute's value (what the popfile set), 1.0 when it has none. */
static float Charge_AttributeValue(int entity, int index)
{
	Address attribute = TF2Attrib_GetByDefIndex(entity, index);
	return attribute == Address_Null ? 1.0 : TF2Attrib_GetValue(attribute);
}

/** Fires faster and (Megacharged, Chaos) moves faster, on top of the popfile's own attributes. */
void Charge_Boost(int client, int tier)
{
	if (!Charge_HasAttributes())
	{
		return;
	}
	for (int slot = 0; slot < CHARGE_WEAPON_SLOTS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon > MaxClients && IsValidEntity(weapon))
		{
			TF2Attrib_SetByDefIndex(weapon, CHARGE_ATTR_FIRE_RATE, Charge_FireRateValue(Charge_AttributeValue(weapon, CHARGE_ATTR_FIRE_RATE), tier));
			g_iChargeWeapon[client][slot] = EntIndexToEntRef(weapon);
		}
	}
	float speed = g_fChargeMoveSpeed[tier];
	if (speed != 1.0)
	{
		TF2Attrib_SetByDefIndex(client, CHARGE_ATTR_MOVE_SPEED, Charge_AttributeValue(client, CHARGE_ATTR_MOVE_SPEED) * speed);
		g_fChargeSpeed[client] = speed;
		// A condition change makes TF2 read the new speed now.
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01);
	}
}

/** Divides the boost back out, so the bot's next robot starts from its own values. */
void Charge_Unboost(int client, int tier)
{
	if (!Charge_HasAttributes())
	{
		return;
	}
	if (g_fChargeSpeed[client] != 1.0)
	{
		TF2Attrib_SetByDefIndex(client, CHARGE_ATTR_MOVE_SPEED, Charge_AttributeValue(client, CHARGE_ATTR_MOVE_SPEED) / g_fChargeSpeed[client]);
		g_fChargeSpeed[client] = 1.0;
	}
	for (int slot = 0; slot < CHARGE_WEAPON_SLOTS; slot++)
	{
		int weapon = EntRefToEntIndex(g_iChargeWeapon[client][slot]);
		if (weapon > MaxClients && IsValidEntity(weapon))
		{
			TF2Attrib_SetByDefIndex(weapon, CHARGE_ATTR_FIRE_RATE, Charge_AttributeValue(weapon, CHARGE_ATTR_FIRE_RATE) * g_fChargeFireRate[tier]);
		}
		g_iChargeWeapon[client][slot] = INVALID_ENT_REFERENCE;
	}
}
