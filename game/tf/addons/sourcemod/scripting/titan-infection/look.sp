// titan-infection: how the infected look and what makes them strong. Zombies wear TF2's own zombie skin, as `!zombie`
// of titan-cosmetics/zombie.sp does (without the soul item, one entity less each); robots wear the MvM robot models.

#define LOOK_ZOMBIE_SPEED 330.0
#define LOOK_ROBOT_SPEED 300.0
#define LOOK_ZOMBIE_HEALTH 50
#define LOOK_ROBOT_HEALTH 100
#define LOOK_FIRST_HEALTH 100 // more for the first infected of a round
#define LOOK_ROBOT_PUSH 0.6   // knockback robots take

static const char s_sLookAttribs[][] = {
	"player skin override", "zombiezombiezombiezombie", "SPELL: Halloween voice modulation",
	"move speed bonus", "max health additive bonus", "damage force reduction",
};
static const char s_sBots[RULES_CLASSES][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer" };
static bool s_bLook[MAXPLAYERS + 1];

/** The robot models, when Zombie Escape starts. */
void Look_Precache()
{
	char model[PLATFORM_MAX_PATH];
	for (int class = 1; class < RULES_CLASSES; class++)
	{
		Look_Model(class, model, sizeof(model));
		PrecacheModel(model, true);
	}
}

void Look_Forget(int client)
{
	s_bLook[client] = false;
}

/** Puts the look, the health and the speed on an infected player who is alive. */
void Look_Apply(int client)
{
	int class = view_as<int>(TF2_GetPlayerClass(client));
	bool robot = g_Kind == InfectionKind_Escape;
	int health = robot ? LOOK_ROBOT_HEALTH : LOOK_ZOMBIE_HEALTH;
	if (g_bFirst[client])
	{
		health += LOOK_FIRST_HEALTH;
	}
	s_bLook[client] = true;
	if (robot)
	{
		char model[PLATFORM_MAX_PATH];
		Look_Model(class, model, sizeof(model));
		SetVariantString(model);
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
		Look_Attribute(client, "damage force reduction", LOOK_ROBOT_PUSH);
	}
	else
	{
		SetEntProp(client, Prop_Send, "m_bForcedSkin", 1);
		SetEntProp(client, Prop_Send, "m_nForcedSkin", class == view_as<int>(TFClass_Spy) ? 23 : 5); // BLU
		Look_Attribute(client, "player skin override", 1.0);
		Look_Attribute(client, "zombiezombiezombiezombie", 1.0);
		Look_Attribute(client, "SPELL: Halloween voice modulation", 1.0);
	}
	Look_Attribute(client, "move speed bonus", Rules_SpeedMult(class, robot ? LOOK_ROBOT_SPEED : LOOK_ZOMBIE_SPEED));
	Look_Attribute(client, "max health additive bonus", float(health));
	if (Look_HasAttributes())
	{
		SetEntityHealth(client, Rules_ClassHealth(class) + health);
	}
	TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.001); // the game works out the speed again
}

void Look_Clear(int client)
{
	if (!s_bLook[client])
	{
		return;
	}
	s_bLook[client] = false;
	if (!IsClientInGame(client))
	{
		return;
	}
	if (g_Kind == InfectionKind_Escape)
	{
		SetVariantString("");
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 0);
	}
	else
	{
		SetEntProp(client, Prop_Send, "m_bForcedSkin", 0);
		SetEntProp(client, Prop_Send, "m_nForcedSkin", 0);
	}
	if (Look_HasAttributes())
	{
		char name[48];
		for (int i = 0; i < sizeof(s_sLookAttribs); i++)
		{
			strcopy(name, sizeof(name), s_sLookAttribs[i]);
			TF2Attrib_RemoveByName(client, name);
		}
	}
	if (IsPlayerAlive(client))
	{
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.001);
	}
}

/** tf2attributes is optional: without it the infected have the look but no more health or speed. */
bool Look_HasAttributes()
{
	return GetFeatureStatus(FeatureType_Native, "TF2Attrib_SetByName") == FeatureStatus_Available;
}

static void Look_Attribute(int client, char[] name, float value)
{
	if (Look_HasAttributes())
	{
		TF2Attrib_SetByName(client, name, value);
	}
}

static void Look_Model(int class, char[] model, int maxlen)
{
	FormatEx(model, maxlen, "models/bots/%s/bot_%s.mdl", s_sBots[Rules_Class(class)], s_sBots[Rules_Class(class)]);
}
