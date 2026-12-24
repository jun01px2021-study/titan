// titan-consumables: how a Royal Titan and a Mega Hulk look (titantf/titan#1906).
// The whole player has the colour: the body and every cosmetic on it, which
// covers a worn skin too, as that is a cosmetic over a hidden body. A cosmetic
// that comes on later (a resupply, a respawn effect) gets it on the next check,
// and whatever colour each had before comes back at the end. A Mega Hulk also
// has a green outline, light and aura, which are gone while he is hidden.

#define LOOK_AURA "utaunt_glowyplayer_green_parent" // TF2's Emerald Allurement
#define LOOK_LIGHT 2          // green, in s_LightColors (player.sp)
#define LOOK_IN_VIEW "2"      // tf_glow's Mode: only in view, never through a wall
#define LOOK_EFFECTS 3        // outline, light and aura

static bool s_bLookOn[MAXPLAYERS + 1];
static bool s_bLookGlow[MAXPLAYERS + 1];
static int s_iLookColor[MAXPLAYERS + 1][3];
static int s_iLookEffect[MAXPLAYERS + 1][LOOK_EFFECTS]; // references, 0 = none
static int s_iLookRef[TITAN_ENTITY_SLOTS]; // whose colour the next one is, as a reference
static int s_iLookOwn[TITAN_ENTITY_SLOTS]; // 0xRRGGBB before ours

void ColossusLook_Precache()
{
	Titan_PrecacheParticle(LOOK_AURA);
}

void ColossusLook_On(int client, const int color[3], bool glow)
{
	s_bLookOn[client] = true;
	s_bLookGlow[client] = glow;
	s_iLookColor[client] = color;
	ColossusLook_Think(client, true);
}

/** Every tick: the effects go at once when the player hides. On a check the colour and the effects are complete again. */
void ColossusLook_Think(int client, bool check)
{
	if (!s_bLookOn[client])
	{
		return;
	}
	bool hidden = Titan_IsHidden(client);
	if (hidden)
	{
		ColossusLook_Drop(client);
	}
	if (check)
	{
		ColossusLook_Paint(client, true);
		if (s_bLookGlow[client] && !hidden)
		{
			ColossusLook_Glow(client);
		}
	}
}

/** The player's own colours again. Must be in game. */
void ColossusLook_Off(int client)
{
	if (s_bLookOn[client])
	{
		s_bLookOn[client] = false;
		ColossusLook_Paint(client, false);
	}
	ColossusLook_Drop(client);
}

/** The body and every cosmetic of `client` get the colour, or their own back. */
static void ColossusLook_Paint(int client, bool on)
{
	ColossusLook_PaintOne(client, client, on);
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (Titan_EntSlot(entity) && GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client)
		{
			ColossusLook_PaintOne(client, entity, on);
		}
	}
}

static void ColossusLook_PaintOne(int client, int entity, bool on)
{
	int r, g, b, a;
	GetEntityRenderColor(entity, r, g, b, a);
	bool ours = r == s_iLookColor[client][0] && g == s_iLookColor[client][1] && b == s_iLookColor[client][2];
	if (on && !ours && a > 0) // titan-cosmetics hides a cosmetic with no alpha: left alone
	{
		s_iLookRef[entity] = EntIndexToEntRef(entity);
		s_iLookOwn[entity] = (r << 16) | (g << 8) | b;
		SetEntityRenderColor(entity, s_iLookColor[client][0], s_iLookColor[client][1], s_iLookColor[client][2], a);
	}
	else if (!on && ours)
	{
		// One that copied our colour from another cosmetic never had its own.
		int own = s_iLookRef[entity] == EntIndexToEntRef(entity) ? s_iLookOwn[entity] : 0xFFFFFF;
		SetEntityRenderColor(entity, (own >> 16) & 0xFF, (own >> 8) & 0xFF, own & 0xFF, a);
	}
}

static int ColossusLook_Entity(int client, int effect)
{
	int entity = s_iLookEffect[client][effect] == 0 ? -1 : EntRefToEntIndex(s_iLookEffect[client][effect]);
	return Titan_IsValidEnt(entity) ? entity : -1;
}

/** The outline, light and aura that are not there yet. */
static void ColossusLook_Glow(int client)
{
	for (int effect = 0; effect < LOOK_EFFECTS; effect++)
	{
		if (ColossusLook_Entity(client, effect) != -1 || !Titan_CanSpawnEntity())
		{
			continue;
		}
		int entity = -1;
		switch (effect)
		{
			case 0: entity = ColossusLook_Outline(client);
			case 1: entity = Player_CreateLight(client, LOOK_LIGHT);
			case 2: entity = Titan_AttachParticle(client, LOOK_AURA);
		}
		s_iLookEffect[client][effect] = Titan_IsValidEnt(entity) ? EntIndexToEntRef(entity) : 0;
	}
}

/** tf_glow finds its target by name as it spawns: the player gets one for that moment. */
static int ColossusLook_Outline(int client)
{
	int glow = CreateEntityByName("tf_glow");
	if (!Titan_IsValidEnt(glow))
	{
		return -1;
	}
	char before[128], name[40], color[24];
	GetEntPropString(client, Prop_Data, "m_iName", before, sizeof(before));
	FormatEx(name, sizeof(name), "titan_colossus_%d", client);
	FormatEx(color, sizeof(color), "%d %d %d 255", s_iLookColor[client][0], s_iLookColor[client][1], s_iLookColor[client][2]);
	DispatchKeyValue(client, "targetname", name);
	DispatchKeyValue(glow, "target", name);
	DispatchKeyValue(glow, "GlowColor", color);
	DispatchKeyValue(glow, "Mode", LOOK_IN_VIEW);
	DispatchSpawn(glow);
	DispatchKeyValue(client, "targetname", before);
	AcceptEntityInput(glow, "Enable");
	return glow;
}

/** The outline, light and aura go; also for a player on the way out. */
void ColossusLook_Drop(int client)
{
	for (int effect = 0; effect < LOOK_EFFECTS; effect++)
	{
		int entity = ColossusLook_Entity(client, effect);
		if (entity != -1)
		{
			RemoveEntity(entity);
		}
		s_iLookEffect[client][effect] = 0;
	}
}
