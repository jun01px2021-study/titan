// titan-legends: TF2's own dropped copy of a legend's signature weapon (a death,
// a feign death, a swap for a weapon on the ground) and of the legend robot's
// weapon is removed, so there is only ever one (weapon-hold.sp).

/** TF2's own dropped copy within this range and time of a death or swap goes. */
#define WEAPONHOLD_COPY_RANGE    250.0
#define WEAPONHOLD_COPY_SECONDS  1.5
#define WEAPONHOLD_RECENT_MAX    16

/* Deaths whose TF2 dropped-weapon copy must go (defindex 0 = any weapon). */
static float s_fRecentPos[WEAPONHOLD_RECENT_MAX][3];
static float s_fRecentAt[WEAPONHOLD_RECENT_MAX];
static int s_iRecentDefindex[WEAPONHOLD_RECENT_MAX];
static int s_iRecentNext;

void WeaponCopies_Reset()
{
	for (int i = 0; i < WEAPONHOLD_RECENT_MAX; i++)
	{
		s_fRecentAt[i] = 0.0;
	}
}

/** TF2's dropped weapon at `pos` in the next moments goes (defindex 0 = any: the legend robot's). */
void WeaponHold_Remember(const float pos[3], int defindex)
{
	int i = s_iRecentNext;
	s_iRecentNext = (s_iRecentNext + 1) % WEAPONHOLD_RECENT_MAX;
	s_fRecentPos[i][0] = pos[0];
	s_fRecentPos[i][1] = pos[1];
	s_fRecentPos[i][2] = pos[2];
	s_fRecentAt[i] = GetGameTime();
	s_iRecentDefindex[i] = defindex;
}

void WeaponHold_OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "tf_dropped_weapon"))
	{
		SDKHook(entity, SDKHook_SpawnPost, WeaponHold_OnDroppedSpawn);
	}
}

public void WeaponHold_OnDroppedSpawn(int entity)
{
	RequestFrame(WeaponHold_CheckDropped, EntIndexToEntRef(entity));
}

/** A dropped weapon from a legend's death, or a copy of a legend weapon, goes. */
public void WeaponHold_CheckDropped(any ref)
{
	int entity = EntRefToEntIndex(ref);
	if (entity == INVALID_ENT_REFERENCE || !HasEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"))
	{
		return;
	}
	int defindex = GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex");
	float pos[3];
	GetEntPropVector(entity, Prop_Send, "m_vecOrigin", pos);
	float now = GetGameTime();
	for (int i = 0; i < WEAPONHOLD_RECENT_MAX; i++)
	{
		if (s_fRecentAt[i] > 0.0 && now - s_fRecentAt[i] <= WEAPONHOLD_COPY_SECONDS
			&& (s_iRecentDefindex[i] == 0 || s_iRecentDefindex[i] == defindex)
			&& GetVectorDistance(pos, s_fRecentPos[i]) <= WEAPONHOLD_COPY_RANGE)
		{
			RemoveEntity(entity);
			return;
		}
	}
	// A holder who swapped the legend weapon for one on the ground: the copy goes, the weapon itself lies there.
	for (int client = 1; client <= MaxClients; client++)
	{
		int slot = WeaponHold_SwappedSlot(client, defindex);
		if (slot == -1)
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		if (GetVectorDistance(pos, at) <= WEAPONHOLD_COPY_RANGE)
		{
			RemoveEntity(entity);
			if (!WeaponHold_ToGround(client, slot))
			{
				WeaponHold_ForgetSlot(client, slot);
			}
			return;
		}
	}
}
