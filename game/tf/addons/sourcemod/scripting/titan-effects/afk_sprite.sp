// titan-effects: the AFK sprite's art (#833). Own art on FastDL (release
// content-20261222-afk-sprite), not in the Titan Core pack, so clients fetch
// both files on join. When it is drawn is decided in emote.sp and emote_pure.sp.

#define EMOTE_AFK_SPRITE "materials/Titan2/Content/Misc/AFK_Moon.vmt"
#define EMOTE_AFK_TEXTURE "materials/Titan2/Content/Misc/AFK_Moon.vtf"

/** Emote textures are 128 px wide, the AFK one 256: 12.8 and 15.4 units in the world. */
#define EMOTE_SCALE 0.1
#define EMOTE_AFK_SCALE 0.06

void AfkSprite_OnMapStart()
{
	PrecacheModel(EMOTE_AFK_SPRITE, true);
	AddFileToDownloadsTable(EMOTE_AFK_SPRITE);
	AddFileToDownloadsTable(EMOTE_AFK_TEXTURE);
}

bool Emote_IsAfkSprite(const char[] sprite)
{
	return StrEqual(sprite, EMOTE_AFK_SPRITE, false);
}

float Emote_Scale(const char[] sprite)
{
	return Emote_IsAfkSprite(sprite) ? EMOTE_AFK_SCALE : EMOTE_SCALE;
}
