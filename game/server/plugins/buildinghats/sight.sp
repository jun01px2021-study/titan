// buildinghats: who is sent the hats of buildings and their effects (titantf/titan#1998). For the hats a player has
// equipped (sets.sp) and for the free random ones.
// - Nobody is sent the effects of more than the nearest SET_NEAR buildings, worked out twice a second; the transmit
//   hook only reads it.
// - A player with Low Performance Mode is sent no hat and no effect, one who hides particle effects no effect.

#define SET_RANGE       1200.0 // units from the eyes of a player
#define SET_NEAR        4
#define SET_SLOTS       32     // buildings whose hats have an effect

static bool s_Low[MAXPLAYERS + 1];       // Low Performance Mode
static bool s_NoEffects[MAXPLAYERS + 1]; // the setting hideEffects

static int s_Viewers;                    // players with one of those two
static int s_Slot[SET_SLOTS];            // the building with this effect slot
static int s_SlotOf[MAX_BUILDINGS];      // of an effect of a set: its slot + 1; 0 = a hat, or the effect of a free one
static bool s_IsEffect[MAX_BUILDINGS];
static bool s_Sees[SET_SLOTS][MAXPLAYERS + 1];

/** A new effect on a hat of a set. False when too many buildings have one: then it should go. */
bool Sight_Effect(int building, int effect)
{
	int slot = EffectSlot(building);
	if (slot == -1 || effect >= MAX_BUILDINGS)
	{
		return false;
	}
	s_SlotOf[effect] = slot + 1;
	s_IsEffect[effect] = true;
	SDKHook(effect, SDKHook_SetTransmit, Hook_HatTransmit);
	Titan_LetHookDecide(effect);
	return true;
}

/** The place of the building in s_Sees, or -1 when all are taken. */
static int EffectSlot(int building)
{
	int ref = EntIndexToEntRef(building), empty = -1;
	for (int i = 0; i < SET_SLOTS; i++)
	{
		if (s_Slot[i] == ref)
		{
			return i;
		}
		if (empty == -1 && (s_Slot[i] == 0 || EntRefToEntIndex(s_Slot[i]) <= MaxClients))
		{
			empty = i;
		}
	}
	if (empty != -1)
	{
		s_Slot[empty] = ref;
		for (int viewer = 0; viewer <= MaxClients; viewer++)
		{
			s_Sees[empty][viewer] = false;
		}
	}
	return empty;
}

/** Whose effects each player is sent: those of the nearest buildings. */
void Sight_See()
{
	int slots[SET_SLOTS], count = 0;
	float at[SET_SLOTS][3];
	for (int i = 0; i < SET_SLOTS; i++)
	{
		int building = s_Slot[i] == 0 ? -1 : EntRefToEntIndex(s_Slot[i]);
		if (building <= MaxClients)
		{
			s_Slot[i] = 0;
			continue;
		}
		for (int n = 0; n < MINIHAT_LIMIT; n++)
		{
			int effect = MiniHat_Entity(g_SetShine[building * MINIHAT_LIMIT + n]);
			if (effect != -1)
			{
				Titan_LetHookDecide(effect); // the game may have set it again
			}
		}
		GetEntPropVector(building, Prop_Data, "m_vecAbsOrigin", at[count]);
		slots[count++] = i;
	}
	float distance[SET_SLOTS], eye[3];
	bool sees[SET_SLOTS];
	for (int viewer = 1; viewer <= MaxClients && count > 0; viewer++)
	{
		bool looks = IsClientInGame(viewer) && !IsFakeClient(viewer) && !s_Low[viewer] && !s_NoEffects[viewer];
		if (looks)
		{
			GetClientEyePosition(viewer, eye);
		}
		for (int i = 0; i < count; i++)
		{
			sees[i] = s_Sees[slots[i]][viewer];
			distance[i] = looks ? GetVectorDistance(at[i], eye, true) : -1.0;
			if (distance[i] > SET_RANGE * SET_RANGE)
			{
				distance[i] = -1.0;
			}
		}
		Unusual_Nearest(distance, sees, count, SET_NEAR);
		for (int i = 0; i < count; i++)
		{
			s_Sees[slots[i]][viewer] = sees[i];
		}
	}
}

/** Players who are not sent hats, or not their effects. The hats have a hook only while there is one. */
void Sight_Set(int client, bool low, bool noEffects)
{
	bool before = s_Low[client] || s_NoEffects[client], now = low || noEffects;
	s_Low[client] = low;
	s_NoEffects[client] = noEffects;
	if (before == now)
	{
		return;
	}
	s_Viewers += now ? 1 : -1;
	if (!now || s_Viewers != 1)
	{
		return;
	}
	int building = -1;
	while ((building = FindEntityByClassname(building, "obj_*")) != -1)
	{
		if (Set_Kind(building) == Hat_None)
		{
			continue;
		}
		HookRef(g_hatEnt[building], false);
		HookRef(g_particleEnt[building], true);
		for (int n = 0; n < MINIHAT_LIMIT; n++)
		{
			HookRef(g_SetHat[building * MINIHAT_LIMIT + n], false);
		}
	}
}

static void HookRef(int ref, bool effect)
{
	int entity = MiniHat_Entity(ref);
	if (entity != -1)
	{
		SDKUnhook(entity, SDKHook_SetTransmit, Hook_HatTransmit); // from an earlier such player
		Sight_Hook(entity, effect);
	}
}

/** Every new hat, and the effect of a free one. */
void Sight_Hook(int entity, bool effect)
{
	if (entity <= MaxClients || entity >= MAX_BUILDINGS)
	{
		return;
	}
	s_IsEffect[entity] = effect;
	s_SlotOf[entity] = 0;
	if (s_Viewers > 0)
	{
		SDKHook(entity, SDKHook_SetTransmit, Hook_HatTransmit);
	}
}

public Action Hook_HatTransmit(int entity, int viewer)
{
	Titan_LetHookDecide(entity);
	if (viewer < 1 || viewer > MaxClients)
	{
		return Plugin_Continue;
	}
	if (s_Low[viewer] || (s_IsEffect[entity] && s_NoEffects[viewer]))
	{
		return Plugin_Handled;
	}
	return s_SlotOf[entity] == 0 || s_Sees[s_SlotOf[entity] - 1][viewer] ? Plugin_Continue : Plugin_Handled;
}
