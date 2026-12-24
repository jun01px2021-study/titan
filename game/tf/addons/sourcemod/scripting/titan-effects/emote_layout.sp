// titan-effects: where the emote or AFK sprite floats and how big it is
// (#1445, include/titan/overhead.inc). It sits just above the head at any
// player size, crouched or not, and above the title (titan-hud) when the
// player wears one, whatever size the title is drawn at (#1676). The live
// sprite is moved and resized in place, and only when one of those changed.

#define EMOTE_LAYOUT_TICK 0.2
#define EMOTE_CHILDREN_MAX 64          // entities on a player looked through for a title

static int s_iSprite[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static float s_flScale[MAXPLAYERS + 1];
static bool s_bDucked[MAXPLAYERS + 1];
static float s_flText[MAXPLAYERS + 1];  // the size of the text over them, 0.0 without one

void EmoteLayout_Init()
{
	CreateTimer(EMOTE_LAYOUT_TICK, Timer_EmoteLayout, _, TIMER_REPEAT);
}

/** The size the text over the player is drawn at (their title, or a legend's name), 0.0 without one. */
static float EmoteLayout_TextSize(int client)
{
	char classname[32];
	int child = GetEntPropEnt(client, Prop_Data, "m_hMoveChild");
	for (int i = 0; child != -1 && i < EMOTE_CHILDREN_MAX; i++)
	{
		if (GetEntityClassname(child, classname, sizeof(classname)) && StrEqual(classname, "point_worldtext"))
		{
			return HasEntProp(child, Prop_Send, "m_flTextSize") ? GetEntPropFloat(child, Prop_Send, "m_flTextSize")
				: Titan_OverheadTextSize(Titan_OverheadPlayerScale(client));
		}
		child = GetEntPropEnt(child, Prop_Data, "m_hMovePeer");
	}
	return 0.0;
}

/** The anchor of the sprite over `client`: their own, or the one a disguised Spy copies (#1841). -1 without one. */
int Emote_Anchor(int client)
{
	int anchor = EntRefToEntIndex(g_iEmoteAnchor[client]);
	return anchor > MaxClients ? anchor : Disguise_Anchor(client);
}

/** Put the sprite and its anchor (parented to the player) at the place and size last read. */
static void EmoteLayout_Apply(int client, int anchor, int sprite)
{
	float pos[3];
	pos[2] = Titan_OverheadIconHeight(s_flScale[client], s_bDucked[client], s_flText[client] > 0.0, _,
		s_flText[client] / Titan_OverheadFactor(s_flScale[client]));
	TeleportEntity(anchor, pos, NULL_VECTOR, NULL_VECTOR); // parented: in the player's space
	Titan_OverheadSetIcon(sprite, Titan_OverheadIconSize(s_flScale[client]));
}

/** A new sprite on `client`; its anchor is parented and g_bEmoteAfkDrawn is set. */
void EmoteLayout_Start(int client, int anchor, int sprite)
{
	s_iSprite[client] = EntIndexToEntRef(sprite);
	s_flScale[client] = Titan_OverheadPlayerScale(client);
	s_bDucked[client] = Titan_OverheadDucked(client);
	s_flText[client] = EmoteLayout_TextSize(client);
	EmoteLayout_Apply(client, anchor, sprite);
}

/** Every 0.2 s: follow the players with a sprite up who changed size, crouched, or whose title came, went or was resized. */
public Action Timer_EmoteLayout(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		int anchor = Emote_Anchor(client);
		int sprite = EntRefToEntIndex(s_iSprite[client]);
		if (anchor <= MaxClients || sprite <= MaxClients || !IsClientInGame(client))
		{
			continue;
		}
		float scale = Titan_OverheadPlayerScale(client);
		bool ducked = Titan_OverheadDucked(client);
		float text = EmoteLayout_TextSize(client);
		if (scale == s_flScale[client] && ducked == s_bDucked[client] && text == s_flText[client])
		{
			continue;
		}
		s_flScale[client] = scale;
		s_bDucked[client] = ducked;
		s_flText[client] = text;
		EmoteLayout_Apply(client, anchor, sprite);
	}
	return Plugin_Continue;
}

/** A frame after a hiding condition ended: the emote and trail are back when no other one still hides the player (#1446). */
public void Frame_EffectsUnhide(int userid)
{
	int client = GetClientOfUserId(userid);
	if (!Effects_IsHuman(client) || !IsPlayerAlive(client) || Titan_IsHidden(client))
	{
		return;
	}
	Trail_Schedule(client);
	if (EntRefToEntIndex(g_iEmoteAnchor[client]) <= MaxClients)
	{
		Emote_Show(client);
	}
}
