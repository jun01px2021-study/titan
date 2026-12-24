// Throwing one of TF2's Halloween spell projectiles without a spellbook: the spells
// robots drop (titan-mvm/spells-cast.sp, #883) and the Spell Caller of the shop
// (titan-consumables/conjure.sp, #290). TF2 does the rest: the hit, the damage, the
// kill icon, and no harm to the caster's own team.
#if defined _titan_spell_throw_included
 #endinput
#endif
#define _titan_spell_throw_included

#include <sdktools>
#include <titan/common/entity>

#define TITAN_SPELL_SPEED 1100.0
#define TITAN_SPELL_ORB_SPEED 450.0 // tf_projectile_lightningorb is a slow one

/**
 * One spell projectile from the eyes of `client`, where they look. The caller
 * checks for entity room first. False when it could not be made.
 */
stock bool Titan_ThrowSpell(int client, const char[] classname, float speed)
{
	int projectile = CreateEntityByName(classname);
	if (!Titan_IsValidEnt(projectile))
	{
		return false;
	}
	float from[3], angles[3], ahead[3], velocity[3];
	GetClientEyePosition(client, from);
	GetClientEyeAngles(client, angles);
	GetAngleVectors(angles, ahead, NULL_VECTOR, NULL_VECTOR);
	for (int axis = 0; axis < 3; axis++)
	{
		from[axis] += ahead[axis] * 16.0;
		velocity[axis] = ahead[axis] * speed;
	}
	int team = GetClientTeam(client);
	SetEntPropEnt(projectile, Prop_Send, "m_hOwnerEntity", client);
	if (HasEntProp(projectile, Prop_Send, "m_hThrower"))
	{
		SetEntPropEnt(projectile, Prop_Send, "m_hThrower", client);
	}
	SetEntProp(projectile, Prop_Send, "m_iTeamNum", team);
	SetEntProp(projectile, Prop_Send, "m_nSkin", team - 2);
	TeleportEntity(projectile, from, angles, NULL_VECTOR);
	if (!DispatchSpawn(projectile))
	{
		RemoveEntity(projectile);
		return false;
	}
	TeleportEntity(projectile, NULL_VECTOR, NULL_VECTOR, velocity);
	return true;
}
