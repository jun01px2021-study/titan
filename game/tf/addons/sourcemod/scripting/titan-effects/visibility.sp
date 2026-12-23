// titan-effects: custom-content entities (emote sprites, trails) are
// transmitted to every human player (legacy Hook_VisibleToInstalled of
// titan/content.sp, applied to item effects). Their files are default Titan
// content that every player downloads on join (titantf/titan#53, #182), so
// they no longer hide from players whose Custom Item Sounds setting is off;
// that setting still mutes the item sounds (sound.sp).

public Action Hook_VisibleToInstalled(int entity, int client)
{
	return Effects_IsHuman(client) ? Plugin_Continue : Plugin_Handled;
}

/** Trails: also not for a player in Low Performance Mode. */
public Action Hook_TrailTransmit(int entity, int client)
{
	Titan_LetHookDecide(entity);
	return Effects_IsHuman(client) && !g_Settings[client].lowPerformance ? Plugin_Continue : Plugin_Handled;
}
