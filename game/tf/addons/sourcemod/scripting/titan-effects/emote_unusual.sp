// titan-effects: the TF2 effect of an Unusual emote or AFK sprite (titantf/titan#1727).
// titan-hud plays it around the sprite, with the effects of titles, and asks for it
// with TitanEffects_HeadSprite. A Royale Emote (#287) puts the effect its user picked
// around all their emotes instead.

/** Of the sprite over the player's head: "<hat|taunt|weapon> <particle system>", "" without one. */
char g_sEmoteUnusual[MAXPLAYERS + 1][96];

/** The Royale Emote: an effect of <titan/royale-emote>, ROYALE_RANDOM or ROYALE_NONE. */
int g_iRoyale[MAXPLAYERS + 1];
static int s_iRoyaleNow[MAXPLAYERS + 1]; // the effect Random is on

/** Royale Emote: from the emote that is up now. */
void EmoteUnusual_SetRoyale(int client, int effect)
{
	g_iRoyale[client] = effect;
	EmoteUnusual_Start(client, g_sCurrentEmote[client]);
}

/** A sprite is drawn: Random moves on to another effect. */
void EmoteUnusual_Start(int client, const char[] sprite)
{
	if (g_iRoyale[client] == ROYALE_RANDOM)
	{
		int next = GetRandomInt(1, ROYALE_EFFECTS - 1);
		s_iRoyaleNow[client] = next < s_iRoyaleNow[client] ? next : next + 1; // never the same twice in a row
	}
	EmoteUnusual_Load(client, sprite);
}

/** A new loadout: the sprite the player shows may now come from another copy. */
void EmoteUnusual_Reload(int client)
{
	EmoteUnusual_Load(client, g_sCurrentEmote[client]);
}

/** The effect of the equipped copy `sprite` is drawn from. */
void EmoteUnusual_Load(int client, const char[] sprite)
{
	g_sEmoteUnusual[client][0] = '\0';
	if (sprite[0] == '\0')
	{
		return;
	}
	if (g_iRoyale[client] != ROYALE_NONE && !Emote_IsAfkSprite(sprite))
	{
		Royale_Spec(g_iRoyale[client] == ROYALE_RANDOM ? s_iRoyaleNow[client] : g_iRoyale[client],
			g_sEmoteUnusual[client], sizeof(g_sEmoteUnusual[]));
		return;
	}
	if (EmoteUnusual_Is(sprite, EMOTE_AFK_PREFIX, g_sAfkSprite[client]))
	{
		EmoteUnusual_Read(client, "afksprite");
		return;
	}
	char slot[16];
	for (int i = 0; i < EFFECT_SLOTS; i++)
	{
		if (EmoteUnusual_Is(sprite, EMOTE_SPRITE_DIR, g_sEmote[client][i]))
		{
			FormatEx(slot, sizeof(slot), "emote%d", i + 1);
			if (EmoteUnusual_Read(client, slot)) // the same emote can be in two slots
			{
				return;
			}
		}
	}
}

static bool EmoteUnusual_Is(const char[] sprite, const char[] prefix, const char[] itemFunction)
{
	char path[PLATFORM_MAX_PATH];
	FormatEx(path, sizeof(path), "%s%s.vmt", prefix, itemFunction);
	return itemFunction[0] != '\0' && StrEqual(sprite, path, false);
}

static bool EmoteUnusual_Read(int client, const char[] slot)
{
	char path[64];
	FormatEx(path, sizeof(path), "loadout.slots.%s.unusual", slot);
	if (!g_bApi || !TitanAPI_GetString(client, path, g_sEmoteUnusual[client], sizeof(g_sEmoteUnusual[])))
	{
		g_sEmoteUnusual[client][0] = '\0';
	}
	return g_sEmoteUnusual[client][0] != '\0';
}
