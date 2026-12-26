// Asks a real TF2 server who hears whom, for game/tests/voice-mute.sh (titantf/titan#1919). Never on a live server.
// It runs titan-server/voicechat.sp itself. `voice_report` gives the engine's own answer: the engine sends a player's
// voice to nobody it answers 0 for.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <basecomm>

#include "titan-server/voicechat.sp"

public Plugin myinfo = { name = "voice mute test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

static Handle g_hHears;
static Address g_pVoiceServer;

public void OnPluginStart()
{
	VoiceChat_Init();
	RegServerCmd("voice_report", Command_Report);
	RegServerCmd("voice_vote", Command_Vote);

	StartPrepSDKCall(SDKCall_Static);
	PrepSDKCall_SetSignature(SDKLibrary_Engine, "@CreateInterface", 0);
	PrepSDKCall_AddParameter(SDKType_String, SDKPass_Pointer);
	PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
	PrepSDKCall_SetReturnInfo(SDKType_PlainOldData, SDKPass_Plain);
	Handle create = EndPrepSDKCall();
	if (create != null)
	{
		g_pVoiceServer = SDKCall(create, "VoiceServer002", 0);
		delete create;
	}
	// IVoiceServer::GetClientListening, after the two entries of the destructor on Linux. Its header says (receiver,
	// sender), but TF2 answers whether the second one hears the first: the same bit SV_BroadcastVoiceData looks at.
	StartPrepSDKCall(SDKCall_Raw);
	PrepSDKCall_SetVirtual(2);
	PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
	PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
	PrepSDKCall_SetReturnInfo(SDKType_Bool, SDKPass_Plain);
	g_hHears = EndPrepSDKCall();
	LogMessage("VOICE loaded, engine voice %s", g_pVoiceServer != Address_Null && g_hHears != null ? "found" : "missing");
}

public void OnConfigsExecuted() { VoiceChat_Apply(); }

/** A player's game says this when it joins; a bot has no game to say it. */
public void OnClientPutInServer(int client) { CreateTimer(1.0, Timer_VoiceOn, GetClientUserId(client)); }

public Action Timer_VoiceOn(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && IsClientInGame(client))
	{
		FakeClientCommand(client, "VModEnable 1");
	}
	return Plugin_Stop;
}

static int Voice_Find(const char[] wanted)
{
	char name[MAX_NAME_LENGTH];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && GetClientName(client, name, sizeof(name)) && StrEqual(name, wanted))
		{
			return client;
		}
	}
	return 0;
}

public Action Command_Report(int args)
{
	int alice = Voice_Find("Alice");
	int bob = Voice_Find("Bob");
	if (alice == 0 || bob == 0 || g_pVoiceServer == Address_Null || g_hHears == null)
	{
		LogMessage("VOICE report: not ready, Alice %d Bob %d", alice, bob);
		return Plugin_Handled;
	}
	LogMessage("VOICE report: Bob hears Alice %d, Alice hears Bob %d, Alice muted %d, flag %d",
		SDKCall(g_hHears, g_pVoiceServer, alice, bob), SDKCall(g_hHears, g_pVoiceServer, bob, alice),
		BaseComm_IsClientMuted(alice), (GetClientListeningFlags(alice) & VOICE_MUTED) != 0);
	return Plugin_Handled;
}

/** What a passed vote does (game/server/plugins/votemute.sp). */
public Action Command_Vote(int args)
{
	int alice = Voice_Find("Alice");
	if (alice != 0)
	{
		BaseComm_SetClientMute(alice, true);
	}
	return Plugin_Handled;
}
