// titan-supply: the "Hold [RELOAD]" loot prompt (#1283). Hud text cannot show
// key binds, so the prompt is a marker over what the player looks at, shown to
// that player only; TF2 swaps %+reload% for the key the player has bound to
// reload. Timer_LootPanel (looting.sp) fires it every 0.3 s while aimed at loot.

#define LOOT_PROMPT_ANNOTATION 9500 // + client

void LootPrompt_Show(int client, int target, const char[] text)
{
	char shown[256];
	strcopy(shown, sizeof(shown), text);
	TrimString(shown);
	// Any other % would be read as a key bind and shown as "< NOT BOUND >".
	ReplaceString(shown, sizeof(shown), "%", " percent");
	ReplaceString(shown, sizeof(shown), "[RELOAD]", "[%+reload%]");
	float pos[3];
	GetEntPropVector(target, Prop_Data, "m_vecAbsOrigin", pos);
	Event event = CreateEvent("show_annotation", true);
	if (event == null)
	{
		return;
	}
	event.SetInt("id", LOOT_PROMPT_ANNOTATION + client);
	event.SetInt("follow_entindex", target);
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2]);
	event.SetFloat("lifetime", 0.5);
	event.SetString("text", shown);
	event.SetInt("visibilityBitfield", 1 << (client & 31));
	event.SetBool("show_distance", false);
	event.SetBool("show_effect", false);
	event.SetString("play_sound", "misc/null.wav");
	event.FireToClient(client);
	event.Cancel();
}
