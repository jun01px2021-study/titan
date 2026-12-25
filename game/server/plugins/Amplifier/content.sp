// Amplifier content (included by ../Amplifier.sp): the models, particles and the line that
// shows the plugin running on a map.

// Not in the download list: only players who have the files see them (Look, #1690).
void PrecacheModels()
{
	char path[PLATFORM_MAX_PATH];
	PrecacheModel(MODEL_MDL, true);
	PrecacheModel(STOCK_MDL, true);
	PrecacheModel(STOCK_NEW, true);
	for (int g = 1; g <= 8; g++)
	{
		FormatEx(path, sizeof(path), "%s%d.mdl", GIBS, g);
		if (FileExists(path, true))
		{
			PrecacheModel(path, true);
		}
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
