// Amplifier content (included by ../Amplifier.sp): the model's downloads, particles and the line that
// shows the plugin running on a map.

void AddDownloads()
{
	char path[PLATFORM_MAX_PATH];
	for (int i = 0; i < sizeof(MODEL_EXT); i++)
	{
		FormatEx(path, sizeof(path), "%s%s", MODEL, MODEL_EXT[i]);
		Download(path);
		for (int g = 1; g <= 8; g++)
		{
			FormatEx(path, sizeof(path), "%s%d%s", GIBS, g, MODEL_EXT[i]);
			Download(path);
		}
	}
	for (int i = 0; i < sizeof(SKINS); i++)
	{
		FormatEx(path, sizeof(path), "%s%s.vmt", MATERIALS, SKINS[i]);
		Download(path);
		FormatEx(path, sizeof(path), "%s%s.vtf", MATERIALS, SKINS[i]);
		Download(path);
	}
	PrecacheModel(MODEL_MDL, true);
	for (int g = 1; g <= 8; g++)
	{
		FormatEx(path, sizeof(path), "%s%d.mdl", GIBS, g);
		if (FileExists(path, true))
		{
			PrecacheModel(path, true);
		}
	}
}

void Download(const char[] path)
{
	if (FileExists(path, true))
	{
		AddFileToDownloadsTable(path);
	}
}

void DropParticle(int client)
{
	int p = EntRefToEntIndex(g_iParticle[client]);
	if (p != INVALID_ENT_REFERENCE)
	{
		AcceptEntityInput(p, "Kill");
	}
	g_iParticle[client] = INVALID_ENT_REFERENCE;
}

// A particle on ent; life > 0: removed after that many seconds.
int Particle(int ent, const char[] effect, float life)
{
	int p = CreateEntityByName("info_particle_system");
	if (p == -1)
	{
		return -1;
	}
	float pos[3];
	GetEntPropVector(ent, Prop_Data, "m_vecAbsOrigin", pos);
	TeleportEntity(p, pos, NULL_VECTOR, NULL_VECTOR);
	DispatchKeyValue(p, "effect_name", effect);
	DispatchSpawn(p);
	SetVariantString("!activator");
	AcceptEntityInput(p, "SetParent", ent, p);
	ActivateEntity(p);
	AcceptEntityInput(p, "Start");
	if (life > 0.0)
	{
		char output[64];
		FormatEx(output, sizeof(output), "OnUser1 !self:Kill::%.1f:1", life);
		SetVariantString(output);
		AcceptEntityInput(p, "AddOutput");
		AcceptEntityInput(p, "FireUser1");
	}
	return p;
}

// The line that shows it running on a map (server console and SourceMod log).
void LogState()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	char name[16];
	TFCond cond = Condition();
	ConditionName(cond, name, sizeof(name));
	LogMessage("Amplifier %s on %s: MvM %d, x1000 %d, condition %d (%s), model on server %d", AMP_VERSION, map, IsMvM(), X1000On(), cond, name, g_bModel);
	PrintToServer("[Amplifier] %s on %s: MvM %d, x1000 %d, condition %d (%s), model on server %d", AMP_VERSION, map, IsMvM(), X1000On(), cond, name, g_bModel);
}
