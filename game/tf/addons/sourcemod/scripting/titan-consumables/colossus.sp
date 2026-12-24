// titan-consumables: the body of a Royal Titan and a Mega Hulk (titantf/titan#286).
// giant.sp owns who is one, the size, the time and every clean-up, and calls
// Colossus_On and Colossus_Off for what these two have on top of a size:
//   health  TF2 is told the max health each time it asks (SDKHook_GetMaxHealth),
//           never a stat on the player, so nothing can stay behind
//   no heal the health only goes down, whatever heals the player
//   speed   slower, through tf2attributes (full speed on a server without it)
//   colour  a tint, never over a colour something else gave the player

#define COLOSSUS_SPEED "move speed penalty"

static int s_iColossusMax[MAXPLAYERS + 1];    // the max health while it is on (0 = off)
static int s_iColossusOwn[MAXPLAYERS + 1];    // the player's own max health, as TF2 last worked it out
static int s_iColossusHealth[MAXPLAYERS + 1]; // the lowest health so far
static int s_iColossusColor[MAXPLAYERS + 1][3];

/** The player's max health now, as TF2 and other plugins made it. */
int Colossus_OwnMax(int client)
{
	int own = GetEntProp(client, Prop_Data, "m_iMaxHealth");
	int resource = GetPlayerResourceEntity();
	if (resource > 0 && IsValidEntity(resource))
	{
		int shown = GetEntProp(resource, Prop_Send, "m_iMaxHealth", _, client);
		if (shown > own)
		{
			own = shown;
		}
	}
	return own;
}

void Colossus_On(int client, int health, float speed, const int color[3])
{
	s_iColossusOwn[client] = Colossus_OwnMax(client);
	s_iColossusMax[client] = health;
	s_iColossusHealth[client] = health;
	s_iColossusColor[client] = color;
	SDKHook(client, SDKHook_GetMaxHealth, Colossus_OnGetMaxHealth);
	SDKHook(client, SDKHook_PostThinkPost, Colossus_OnPostThink);
	SetEntityHealth(client, health);
	if (g_bAttrib)
	{
		TF2Attrib_SetByName(client, COLOSSUS_SPEED, speed);
		Colossus_NewSpeed(client);
	}
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (r == 255 && g == 255 && b == 255)
	{
		SetEntityRenderColor(client, color[0], color[1], color[2], a);
	}
}

/** The player's own body again; also for one who just died or respawned. Must be in game. */
void Colossus_Off(int client)
{
	if (s_iColossusMax[client] == 0)
	{
		return;
	}
	int own = s_iColossusOwn[client];
	Colossus_Forget(client);
	SDKUnhook(client, SDKHook_GetMaxHealth, Colossus_OnGetMaxHealth);
	SDKUnhook(client, SDKHook_PostThinkPost, Colossus_OnPostThink);
	if (own > 0 && GetClientHealth(client) > own)
	{
		SetEntityHealth(client, own);
	}
	if (g_bAttrib)
	{
		TF2Attrib_RemoveByName(client, COLOSSUS_SPEED);
		Colossus_NewSpeed(client);
	}
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (r == s_iColossusColor[client][0] && g == s_iColossusColor[client][1] && b == s_iColossusColor[client][2])
	{
		SetEntityRenderColor(client, 255, 255, 255, a);
	}
}

/** Only the state: the player left or the map ended, and the hooks went with them. */
void Colossus_Forget(int client)
{
	s_iColossusMax[client] = 0;
	s_iColossusOwn[client] = 0;
	s_iColossusHealth[client] = 0;
}

/** TF2 works out the move speed again when a speed condition ends. */
static void Colossus_NewSpeed(int client)
{
	TF2Attrib_ClearCache(client);
	if (IsPlayerAlive(client))
	{
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01);
	}
}

public Action Colossus_OnGetMaxHealth(int client, int &maxhealth)
{
	s_iColossusOwn[client] = maxhealth;
	if (s_iColossusMax[client] <= maxhealth)
	{
		return Plugin_Continue;
	}
	maxhealth = s_iColossusMax[client];
	return Plugin_Changed;
}

/** No healing: health above the lowest so far (a Medic, a health kit, a resupply locker) goes again. */
public void Colossus_OnPostThink(int client)
{
	if (s_iColossusMax[client] == 0 || !IsPlayerAlive(client))
	{
		return;
	}
	int health = GetClientHealth(client);
	if (health > s_iColossusHealth[client])
	{
		SetEntityHealth(client, s_iColossusHealth[client]);
	}
	else
	{
		s_iColossusHealth[client] = health;
	}
}
