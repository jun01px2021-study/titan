// titan-effects: spray sounds (#306). Who wears a Spray Sound item sprays with
// its sound: the emote sprays of spray.sp and TF2's own (after nosoop's
// spraysoundreplace). Players with Custom Item Sounds off keep the normal
// sound; everybody else hears the item's instead, at their own volume.

/** What TF2 plays from the spray can of a player's own spray ("SprayCan.Paint"). */
#define SPRAYSOUND_STOCK "player/sprayer.wav"

void SpraySound_Init()
{
	AddNormalSoundHook(Hook_SprayCan);
}

/**
 * Plays the sprayer's item sound to those of `listeners` who hear item sounds.
 * `rest` gets the others, who hear the normal sound; returns how many.
 */
int SpraySound_Play(int sprayer, const int[] listeners, int count, int[] rest)
{
	int kept;
	bool worn = g_sSpraySound[sprayer][0] != '\0';
	if (worn)
	{
		Sound_Precache(g_sSpraySound[sprayer]);
	}
	for (int i = 0; i < count; i++)
	{
		int listener = listeners[i];
		if (!worn || !Effects_IsHuman(listener) || g_Settings[listener].mute)
		{
			rest[kept++] = listener;
			continue;
		}
		EmitSoundToClient(listener, g_sSpraySound[sprayer], sprayer, SNDCHAN_BODY, _, _, g_Settings[listener].volume, 100);
	}
	return kept;
}

/** Runs for every emitted sound, so the cheap checks come first. */
public Action Hook_SprayCan(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH],
	int &entity, int &channel, float &volume, int &level, int &pitch, int &flags,
	char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (entity <= MaxClients || StrContains(sample, SPRAYSOUND_STOCK, false) == -1
		|| !IsValidEntity(entity) || !HasEntProp(entity, Prop_Data, "m_hOwnerEntity"))
	{
		return Plugin_Continue;
	}
	int sprayer = GetEntPropEnt(entity, Prop_Data, "m_hOwnerEntity");
	if (sprayer < 1 || sprayer > MaxClients || !Effects_IsHuman(sprayer))
	{
		return Plugin_Continue;
	}
	int[] rest = new int[numClients + 1];
	int kept = SpraySound_Play(sprayer, clients, numClients, rest);
	if (kept == numClients)
	{
		return Plugin_Continue;
	}
	for (int i = 0; i < kept; i++)
	{
		clients[i] = rest[i];
	}
	numClients = kept;
	return kept == 0 ? Plugin_Stop : Plugin_Changed;
}
