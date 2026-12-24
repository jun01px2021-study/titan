// titan-server: voice chat between players (#1919).
//
// Off while titan_voice_chat is 0. What Security asks for when it is on: Steam's
// own codec and no other, and never next to the old plugins that hook the
// engine's voice code at a fixed place, which a TF2 update can move. Client
// uploads are a separate decision (cvars.sp).

/** Plugins voice chat stays off for, the one that needs the other first. */
static const char g_sVoiceHooks[][] = { "voice_amount.smx", "voiceannounce_ex.smx" };

static ConVar g_cvVoiceChat;

void VoiceChat_Init()
{
	g_cvVoiceChat = CreateConVar("titan_voice_chat", "0", "1 = players can talk to each other (Steam codec). Stays off while voice_amount or voiceannounce_ex runs.", _, true, 0.0, true, 1.0);
	g_cvVoiceChat.AddChangeHook(VoiceChat_OnChanged);
}

/** Staff can switch it off without waiting for the next map. */
public void VoiceChat_OnChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	VoiceChat_Apply();
}

void VoiceChat_Apply()
{
	ConVar enable = FindConVar("sv_voiceenable");
	ConVar codec = FindConVar("sv_voicecodec");
	if (enable == null || codec == null)
	{
		LogError("Voice chat: no sv_voiceenable or sv_voicecodec in this TF2 build (#1919)");
		return;
	}
	// With voice off too: a player learns the codec while joining.
	codec.SetString("steam", true, false);
	char now[32], hook[32];
	codec.GetString(now, sizeof(now));
	bool hooked = VoiceChat_FindHook(hook, sizeof(hook));
	bool on = g_cvVoiceChat.BoolValue && !hooked && StrEqual(now, "steam");
	enable.SetBool(on, true, true);
	LogMessage("Voice chat: titan_voice_chat %d, sv_voiceenable %d, sv_voicecodec %s%s%s",
		g_cvVoiceChat.IntValue, enable.IntValue, now, hooked ? ", held off by " : "", hook);
}

/** A running plugin of g_sVoiceHooks. */
static bool VoiceChat_FindHook(char[] file, int maxlen)
{
	for (int i = 0; i < sizeof(g_sVoiceHooks); i++)
	{
		Handle plugin = FindPluginByFile(g_sVoiceHooks[i]);
		if (plugin != null && GetPluginStatus(plugin) == Plugin_Running)
		{
			strcopy(file, maxlen, g_sVoiceHooks[i]);
			return true;
		}
	}
	file[0] = '\0';
	return false;
}
