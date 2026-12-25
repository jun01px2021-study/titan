// titan-infection: the robots of Zombie Escape speak and step like MvM robots. All of it is TF2's own; a line that has
// no robot version stays as it is. The sound hook is there only while Zombie Escape runs.

#define SOUND_PICK_ZOMBIE "misc/halloween/spell_skeleton_horde_rise.wav"
#define SOUND_PICK_ROBOT "mvm/mvm_tank_start.wav"
#define SOUND_SAMPLE "mvm/mvm_money_pickup.wav"
#define SOUND_EVAC "mvm/mvm_used_powerup.wav"
#define SOUND_STEPS 18

static bool s_bHooked;

void Sounds_Start(InfectionKind kind)
{
	PrecacheSound(kind == InfectionKind_Escape ? SOUND_PICK_ROBOT : SOUND_PICK_ZOMBIE, true);
	PrecacheSound(kind == InfectionKind_Escape ? SOUND_EVAC : SOUND_SAMPLE, true);
	if (kind != InfectionKind_Escape || s_bHooked)
	{
		return;
	}
	char step[PLATFORM_MAX_PATH];
	for (int i = 1; i <= SOUND_STEPS; i++)
	{
		Sounds_Step(i, step, sizeof(step));
		PrecacheSound(step, true);
	}
	AddNormalSoundHook(Sounds_OnSound);
	s_bHooked = true;
}

void Sounds_Stop()
{
	if (s_bHooked)
	{
		RemoveNormalSoundHook(Sounds_OnSound);
		s_bHooked = false;
	}
}

static void Sounds_Step(int number, char[] out, int maxlen)
{
	FormatEx(out, maxlen, "mvm/player/footsteps/robostep_%02d.wav", number);
}

public Action Sounds_OnSound(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH],
	int &entity, int &channel, float &volume, int &level, int &pitch, int &flags,
	char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (entity < 1 || entity > MaxClients || g_Role[entity] != InfectionRole_Infected || !IsClientInGame(entity))
	{
		return Plugin_Continue;
	}
	if (strncmp(sample, "player/footsteps/", 17, false) == 0)
	{
		Sounds_Step(GetRandomInt(1, SOUND_STEPS), sample, sizeof(sample));
		return Plugin_Changed;
	}
	char voice[PLATFORM_MAX_PATH], file[PLATFORM_MAX_PATH];
	if (!Rules_RobotVoice(sample, view_as<int>(TF2_GetPlayerClass(entity)), voice, sizeof(voice)))
	{
		return Plugin_Continue;
	}
	FormatEx(file, sizeof(file), "sound/%s", voice);
	if (!FileExists(file, true))
	{
		return Plugin_Continue;
	}
	PrecacheSound(voice);
	strcopy(sample, sizeof(sample), voice);
	return Plugin_Changed;
}
