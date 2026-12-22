// titan-mvm: what a charged robot looks like (#883, #1461). charge.sp says which robot is
// charged, this file dresses it in its tier's colour:
// - a tint;
// - an outline (stock tf_glow in its "only when visible" mode, so it never shows through a wall);
// - a stock Unusual taunt effect around the whole robot, from the feet up. Only
//   titan_mvm_charge_particles robots have one at once, the strongest tiers first, so a full
//   wave stays light for the players' games; 0 switches the effects off on their own.
// A cloaked, disguised or invisible robot (Spies) wears none of it until it shows itself.
// Everything goes on death, on a new life, on leaving and when the plugin unloads.
//
// Each tier's spawns are logged, at most one line per tier every LOOK_LOG_SECONDS.

#define LOOK_LOG_SECONDS 30.0
// tf_glow's Mode: 0 always, 1 only behind something, 2 only in view.
#define LOOK_GLOW_IN_VIEW "2"

ConVar g_cvLookGlow;
ConVar g_cvLookParticles;

static int g_iLookGlow[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static int g_iLookParticle[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static float g_fLookLogAt[CHARGE_TIERS];

void Look_Init()
{
	g_cvLookGlow = CreateConVar("titan_mvm_charge_glow", "1", "Charged robots have an outline in their tier's colour, only while they are in view (0 off)", _, true, 0.0, true, 1.0);
	g_cvLookParticles = CreateConVar("titan_mvm_charge_particles", "4", "Most charged robots with the big Unusual effect at once, strongest tiers first (0 off: the tint and outline stay)", _, true, 0.0, true, 24.0);
}

void Look_OnMapStart()
{
	for (int tier = CHARGE_OVER; tier < CHARGE_TIERS; tier++)
	{
		Titan_PrecacheParticle(g_sChargeParticles[tier]);
		g_fLookLogAt[tier] = 0.0;
	}
}

/** Only the state: on a map change the entities are gone already. */
void Look_Forget(int client)
{
	g_iLookGlow[client] = INVALID_ENT_REFERENCE;
	g_iLookParticle[client] = INVALID_ENT_REFERENCE;
}

/** A robot was just charged: its look, and the log line of its tier. */
void Look_Start(int client, int tier, const char[] label)
{
	if (!Look_Hidden(client))
	{
		SetEntityRenderColor(client, g_iChargeColor[tier][0], g_iChargeColor[tier][1], g_iChargeColor[tier][2], 255);
	}
	Look_Refresh(client);
	Look_ShareParticles();
	float now = GetGameTime();
	if (Charge_NoticeDue(now, g_fLookLogAt[tier], LOOK_LOG_SECONDS))
	{
		g_fLookLogAt[tier] = now + LOOK_LOG_SECONDS;
		LogMessage("Charged robots: %s %s spawned on wave %d (outline %s, effect %s)", g_sChargeNames[tier], label, Mvm_CurrentWave(),
			Look_Entity(g_iLookGlow[client]) != -1 ? "on" : "off", Look_Entity(g_iLookParticle[client]) != -1 ? g_sChargeParticles[tier] : "off");
	}
}

/** Takes the whole look off a robot of `tier` (0: only what is left of an earlier one). */
void Look_Clear(int client, int tier)
{
	Look_Kill(g_iLookGlow[client]);
	Look_Kill(g_iLookParticle[client]);
	if (tier != CHARGE_NONE && IsClientInGame(client))
	{
		Look_Untint(client, tier);
	}
}

/** Every second for a living charged robot: hidden while it hides, dressed again after. */
void Look_Refresh(int client)
{
	int tier = g_iChargeTier[client];
	if (Look_Hidden(client))
	{
		Look_Clear(client, tier);
		return;
	}
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (r == 255 && g == 255 && b == 255)
	{
		SetEntityRenderColor(client, g_iChargeColor[tier][0], g_iChargeColor[tier][1], g_iChargeColor[tier][2], a);
	}
	if (!g_cvLookGlow.BoolValue)
	{
		Look_Kill(g_iLookGlow[client]);
	}
	else if (Look_Entity(g_iLookGlow[client]) == -1)
	{
		Look_CreateGlow(client, tier);
	}
}

/** Hands the few effects to the strongest robots that show themselves; the others lose theirs. */
void Look_ShareParticles()
{
	int tiers[MAXPLAYERS + 1];
	bool has[MAXPLAYERS + 1];
	bool give[MAXPLAYERS + 1];
	for (int client = 1; client <= MaxClients; client++)
	{
		has[client] = Look_Entity(g_iLookParticle[client]) != -1;
		if (g_iChargeTier[client] != CHARGE_NONE && IsClientInGame(client) && IsPlayerAlive(client) && !Look_Hidden(client))
		{
			tiers[client] = g_iChargeTier[client];
		}
	}
	Charge_PickEffects(tiers, has, give, MaxClients + 1, g_cvLookParticles.IntValue);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (has[client] && !give[client])
		{
			Look_Kill(g_iLookParticle[client]);
		}
		else if (give[client] && !has[client])
		{
			int particle = Titan_AttachParticle(client, g_sChargeParticles[tiers[client]]);
			g_iLookParticle[client] = particle == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(particle);
		}
	}
}

/** A Spy robot that cloaks or disguises loses the look at once, not at the next tick. */
public void TF2_OnConditionAdded(int client, TFCond condition)
{
	if (client >= 1 && client <= MaxClients && g_iChargeTier[client] != CHARGE_NONE && Look_Hides(condition))
	{
		Look_Clear(client, g_iChargeTier[client]);
	}
}

static bool Look_Hides(TFCond condition)
{
	return condition == TFCond_Cloaked || condition == TFCond_Disguising || condition == TFCond_Disguised
		|| condition == TFCond_Stealthed || condition == TFCond_StealthedUserBuffFade;
}

static bool Look_Hidden(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_Cloaked)
		|| TF2_IsPlayerInCondition(client, TFCond_Disguising)
		|| TF2_IsPlayerInCondition(client, TFCond_Disguised)
		|| TF2_IsPlayerInCondition(client, TFCond_Stealthed)
		|| TF2_IsPlayerInCondition(client, TFCond_StealthedUserBuffFade);
}

/** tf_glow finds its target by name as it spawns: the robot gets one for that moment. */
static void Look_CreateGlow(int client, int tier)
{
	if (!Titan_CanSpawnEntity())
	{
		return;
	}
	int glow = CreateEntityByName("tf_glow");
	if (!Titan_IsValidEnt(glow))
	{
		return;
	}
	char before[128];
	GetEntPropString(client, Prop_Data, "m_iName", before, sizeof(before));
	char name[40];
	FormatEx(name, sizeof(name), "titan_mvm_charge_%d", client);
	DispatchKeyValue(client, "targetname", name);
	DispatchKeyValue(glow, "target", name);
	char color[24];
	FormatEx(color, sizeof(color), "%d %d %d 255", g_iChargeColor[tier][0], g_iChargeColor[tier][1], g_iChargeColor[tier][2]);
	DispatchKeyValue(glow, "GlowColor", color);
	DispatchKeyValue(glow, "Mode", LOOK_GLOW_IN_VIEW);
	DispatchSpawn(glow);
	DispatchKeyValue(client, "targetname", before);
	AcceptEntityInput(glow, "Enable");
	g_iLookGlow[client] = EntIndexToEntRef(glow);
}

/** The entity of `ref`, or -1 when it is gone. */
static int Look_Entity(int ref)
{
	int entity = EntRefToEntIndex(ref);
	return entity > MaxClients && IsValidEntity(entity) ? entity : -1;
}

static void Look_Kill(int &ref)
{
	int entity = Look_Entity(ref);
	if (entity != -1)
	{
		AcceptEntityInput(entity, "Kill");
	}
	ref = INVALID_ENT_REFERENCE;
}

/** Back to white, unless something else (a legend) has painted the robot since. */
static void Look_Untint(int client, int tier)
{
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (r == g_iChargeColor[tier][0] && g == g_iChargeColor[tier][1] && b == g_iChargeColor[tier][2])
	{
		SetEntityRenderColor(client, 255, 255, 255, a);
	}
}
