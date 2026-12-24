// The solid part of a supply prop: one hidden box for each part of its shape
// (Supply_Row in globals.sp). Players, shots and blasts meet these boxes, and
// the damage goes on to the visible prop.

#define SUPPLY_SOLID_BBOX 2         // SOLID_BBOX: a world-aligned box; swept player and bullet traces stop at it (SOLID_OBB_YAW lets player hulls through)
#define SUPPLY_COLLISION_SHOTS 0    // COLLISION_GROUP_NONE: the shot boxes meet players, bullets, melee, projectiles and blast lines alike
#define SUPPLY_BLAST_TIME 0.07      // seconds in which one blast or swing reaches every shot box it touches
#define SUPPLY_BLASTS 16            // blasts remembered at a time

/**
 * The shot boxes of a visible supply prop (#925): one hidden info_target per box
 * of the row's shape, all riding the same carrier, and the only solid parts of
 * the prop. Bullet and melee traces test a studio model's hitboxes, not its box,
 * and modelscale throws those off: the Christmas tree (scale 0.5) took no bullet
 * at all, and props scaled up caught shots well outside the model. A model-less
 * entity is hit on its box, so players stop at it and every shot, rocket and
 * blast that reaches it passes its damage on to the visible prop, which keeps
 * its health and damage hooks. False when no box could be made.
 */
bool Supply_CreateShotBoxes(int carrier, int visible, const SupplyModel row, float yaw, const float pos[3])
{
	if (!Titan_EntSlot(visible))
	{
		return false;
	}
	float scale = StringToFloat(row.scale);
	float mins[3], maxs[3];
	int made;
	for (int i = 0; i < row.count; i++)
	{
		for (int k = 0; k < 3; k++)
		{
			mins[k] = row.parts[i * 6 + k] * scale;
			maxs[k] = row.parts[i * 6 + 3 + k] * scale;
		}
		Supply_YawBox(mins, maxs, yaw);
		if (Supply_CreateShotBox(carrier, visible, mins, maxs, pos))
		{
			made++;
		}
	}
	if (made != row.count)
	{
		LogError("%s: only %d of its %d shot boxes could be made", row.model, made, row.count);
	}
	return made > 0;
}

/**
 * One shot box. Players must meet it in their own game too, or they walk on
 * there and the server pulls them back at every step. The game sends an entity
 * without a model to nobody, and a player's game only collides with entities
 * that have one: so the box is always sent (info_target's "transmit to client")
 * and carries an empty model that players' games use and the server does not.
 */
static bool Supply_CreateShotBox(int carrier, int visible, const float mins[3], const float maxs[3], const float pos[3])
{
	int box = CreateEntityByName("info_target");
	if (!Titan_IsValidEnt(box) || !Titan_EntSlot(box))
	{
		if (Titan_IsValidServerEnt(box))
		{
			RemoveEntity(box);
		}
		return false;
	}
	DispatchKeyValueVector(box, "origin", pos);
	DispatchKeyValue(box, "spawnflags", "1"); // SF_INFOTARGET_TRANSMIT_TO_CLIENT
	DispatchSpawn(box);
	if (!Supply_SizeShotBox(box, mins, maxs))
	{
		RemoveEntity(box);
		return false;
	}
	SetEntityRenderMode(box, RENDER_NONE);
	SetEntProp(box, Prop_Send, "m_nModelIndexOverrides", PrecacheModel(MDL_SUPPLY_EMPTY), 4, 0); // 0 = VISION_MODE_NONE, everybody
	SetEntityCollisionGroup(box, SUPPLY_COLLISION_SHOTS);
	SetEntProp(box, Prop_Data, "m_takedamage", 2);
	TeleportEntity(box, pos, NULL_VECTOR, NULL_VECTOR);
	Titan_SetParent(carrier, box);
	g_iShotBoxOwner[box] = EntIndexToEntRef(visible);
	g_iShotBox[box] = g_iShotBox[visible];
	g_iShotBox[visible] = EntIndexToEntRef(box);
	SDKHook(box, SDKHook_OnTakeDamage, Hook_ShotBoxDamage);
	return true;
}

/**
 * Make a new shot box solid at `mins`..`maxs` through the engine's own SetSolid
 * and SetSize, which also file it in the world's collision lists at that size.
 * Writing m_vecMins/Maxs alone left those lists with the empty box it spawned
 * with: players walked into it and most shots missed it. False when VScript did
 * not run.
 */
static bool Supply_SizeShotBox(int box, const float mins[3], const float maxs[3])
{
	float got[3];
	char code[256];
	FormatEx(code, sizeof(code), "self.SetSolid(%d);self.SetSize(Vector(%.3f,%.3f,%.3f),Vector(%.3f,%.3f,%.3f))",
		SUPPLY_SOLID_BBOX, mins[0], mins[1], mins[2], maxs[0], maxs[1], maxs[2]);
	SetVariantString(code);
	AcceptEntityInput(box, "RunScriptCode"); // runs now, in this frame
	GetEntPropVector(box, Prop_Send, "m_vecMaxs", got);
	return GetVectorDistance(got, maxs) < 0.01;
}

/** A shot on a shot box hurts its visible supply prop instead (only one that takes damage: drops and vaults). */
public Action Hook_ShotBoxDamage(int box, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon, float damageForce[3], float damagePosition[3])
{
	int visible = EntRefToEntIndex(g_iShotBoxOwner[box]);
	if (visible > 0 && GetEntProp(visible, Prop_Data, "m_takedamage") == 2)
	{
		float left = Supply_BlastLeft(box, visible, attacker, inflictor, damage, damagetype);
		if (left > 0.0)
		{
			SDKHooks_TakeDamage(visible, inflictor, attacker, left, damagetype, weapon, damageForce, damagePosition, false);
		}
	}
	return Plugin_Handled;
}

enum struct SupplyBlast
{
	int visible;
	int attacker;
	int inflictor;
	int box;
	float time;
	float damage;
}

/**
 * What a hit on `box` still adds to its prop. A blast reaches every shot box of
 * a prop on its own, but the prop is one target: it takes the strongest of them
 * once. Bullets stop at one box, so each one counts.
 */
static float Supply_BlastLeft(int box, int visible, int attacker, int inflictor, float damage, int damagetype)
{
	static SupplyBlast blasts[SUPPLY_BLASTS];
	static int oldest;
	if (damagetype & (DMG_BULLET | DMG_BUCKSHOT))
	{
		return damage;
	}
	int ref = EntIndexToEntRef(visible);
	float now = GetGameTime();
	for (int i = 0; i < SUPPLY_BLASTS; i++)
	{
		if (blasts[i].visible != ref || blasts[i].attacker != attacker || blasts[i].inflictor != inflictor
			|| FloatAbs(now - blasts[i].time) > SUPPLY_BLAST_TIME)
		{
			continue;
		}
		if (blasts[i].box == box)
		{
			break; // the same box again: a new hit
		}
		float left = damage - blasts[i].damage;
		blasts[i].damage = left > 0.0 ? damage : blasts[i].damage;
		return left;
	}
	blasts[oldest].visible = ref;
	blasts[oldest].attacker = attacker;
	blasts[oldest].inflictor = inflictor;
	blasts[oldest].box = box;
	blasts[oldest].time = now;
	blasts[oldest].damage = damage;
	oldest = (oldest + 1) % SUPPLY_BLASTS;
	return damage;
}

/** The visible supply prop of a shot box, else `entity` itself (aim traces meet the shot box first). */
int Supply_ShotTarget(int entity)
{
	if (Titan_EntSlot(entity))
	{
		int visible = EntRefToEntIndex(g_iShotBoxOwner[entity]);
		if (visible > 0)
		{
			return visible;
		}
	}
	return entity;
}

/** A visible supply prop is gone: remove its shot boxes. A shot box is gone: take it out of its prop's list. */
void Supply_ShotBoxDestroyed(int entity)
{
	int next = g_iShotBox[entity];
	int visible = EntRefToEntIndex(g_iShotBoxOwner[entity]);
	bool isBox = g_iShotBoxOwner[entity] != INVALID_ENT_REFERENCE;
	g_iShotBox[entity] = INVALID_ENT_REFERENCE;
	g_iShotBoxOwner[entity] = INVALID_ENT_REFERENCE;
	if (isBox)
	{
		for (int at = visible, i = 0; at > 0 && i < SUPPLY_PARTS; i++)
		{
			int after = EntRefToEntIndex(g_iShotBox[at]);
			if (after == entity)
			{
				g_iShotBox[at] = next;
				break;
			}
			at = after;
		}
		return;
	}
	while (next != INVALID_ENT_REFERENCE)
	{
		int box = EntRefToEntIndex(next);
		if (box <= 0)
		{
			break;
		}
		next = g_iShotBox[box];
		g_iShotBox[box] = INVALID_ENT_REFERENCE;
		g_iShotBoxOwner[box] = INVALID_ENT_REFERENCE;
		AcceptEntityInput(box, "Kill");
	}
}
