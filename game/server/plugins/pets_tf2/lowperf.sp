// Low Performance Mode (titan/lowperf.inc, titantf/titan#1646): such a player is not sent the pets, their parts
// and their particles. The entities get a SetTransmit hook only while such a player is on the server, so without
// one a pet costs nothing more. Pets already out are hooked when the first one comes.

#include <titan/lowperf>

static bool s_Low[MAXPLAYERS + 1];
static int s_LowCount;
static bool s_NoEffects[MAXPLAYERS + 1]; // the setting hideEffects, for the Unusual effects and titles (title.sp, #1949)

void LowPerf_Read(int client)
{
	bool known = g_Api && !IsFakeClient(client);
	int hides;
	s_NoEffects[client] = known && TitanAPI_GetSetting(client, "hideEffects", hides) && hides != 0;
	LowPerf_Set(client, known && Titan_IsLowPerformance(client));
}

/** The player left. */
void LowPerf_Forget(int client)
{
	s_NoEffects[client] = false;
	LowPerf_Set(client, false);
}

bool LowPerf_Is(int client)
{
	return s_Low[client];
}

/** The player wants to see no particle effects. */
bool LowPerf_NoEffects(int client)
{
	return s_NoEffects[client];
}

static void LowPerf_Set(int client, bool low)
{
	if (s_Low[client] == low)
		return;
	s_Low[client] = low;
	s_LowCount += low ? 1 : -1;
	if (!low || s_LowCount != 1)
		return;
	for (int i = 1; i <= MaxClients; i++)
	{
		LowPerf_HookRef(g_PetRef[i]);
		LowPerf_HookRef(g_ParticleRef[i]);
		for (int n = 0; n < ACT_PARTS; n++)
			LowPerf_HookRef(g_Act[i].part[n]);
		Hats_LowPerf(i);
	}
}

/** Every new pet, part, hat and particle. */
void LowPerf_Hook(int entity)
{
	if (s_LowCount > 0)
		SDKHook(entity, SDKHook_SetTransmit, Hook_PetTransmit);
}

void LowPerf_HookRef(int ref)
{
	int entity = ref == 0 || ref == INVALID_ENT_REFERENCE ? -1 : EntRefToEntIndex(ref);
	if (entity <= MaxClients)
		return;
	SDKUnhook(entity, SDKHook_SetTransmit, Hook_PetTransmit); // from an earlier such player
	LowPerf_Hook(entity);
}

public Action Hook_PetTransmit(int entity, int viewer)
{
	Titan_LetHookDecide(entity);
	return viewer > 0 && viewer <= MaxClients && s_Low[viewer] ? Plugin_Handled : Plugin_Continue;
}
