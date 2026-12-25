// backbling-test.sp: what is on the wearers, what the engine sends to whom, and the verdict on it.

/* ------------------------------ the snapshots ------------------------------ */

/** As in spy-disguise/sent.sp. */
void HookTransmit()
{
	GameData conf = new GameData("backbling-test");
	StartPrepSDKCall(SDKCall_Static);
	PrepSDKCall_SetFromConf(conf, SDKConf_Signature, "CreateInterface");
	PrepSDKCall_AddParameter(SDKType_String, SDKPass_Pointer);
	PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
	PrepSDKCall_SetReturnInfo(SDKType_PlainOldData, SDKPass_Plain);
	Handle call = EndPrepSDKCall();
	delete conf;
	if (call == null)
	{
		SetFailState("BB no CreateInterface");
	}
	Address ents = SDKCall(call, "ServerGameEnts001", 0);
	delete call;
	if (ents == Address_Null)
	{
		SetFailState("BB no ServerGameEnts001");
	}
	g_hTransmit = new DynamicHook(7, HookType_Raw, ReturnType_Void, ThisPointer_Ignore);
	g_hTransmit.AddParam(HookParamType_Int);
	g_hTransmit.AddParam(HookParamType_Int);
	g_hTransmit.AddParam(HookParamType_Int);
	g_hTransmit.HookRaw(Hook_Post, ents, Transmit_Post);
}

/** CCheckTransmitInfo: the client's edict at 0, then the PVS (8192 bytes, its size), then the bits of what is sent. */
MRESReturn Transmit_Post(DHookParam params)
{
	Address info = view_as<Address>(params.Get(1));
	Address edict = view_as<Address>(LoadFromAddress(info, NumberType_Int32));
	Address entity = view_as<Address>(LoadFromAddress(edict + view_as<Address>(12), NumberType_Int32));
	for (int who = 0; who < BOTS; who++)
	{
		if (!Here(who) || GetEntityAddress(g_iBot[who]) != entity)
		{
			continue;
		}
		Address bits = view_as<Address>(LoadFromAddress(info + view_as<Address>(8200), NumberType_Int32));
		g_iSnaps[who]++;
		if (!Sent(bits, g_iBot[who]))
		{
			g_iLost++;
		}
		for (int wearer = 0; wearer < WEARERS; wearer++)
		{
			if (Sent(bits, EntRefToEntIndex(g_iProp[wearer])))
			{
				g_iSent[wearer][who]++;
			}
		}
		break;
	}
	return MRES_Ignored;
}

bool Sent(Address bits, int entity)
{
	return entity > 0 && entity < 2048
		&& (LoadFromAddress(bits + view_as<Address>((entity >> 5) * 4), NumberType_Int32) & (1 << (entity & 31))) != 0;
}

/** The models that are on the wearers now. */
public void OnGameFrame()
{
	for (int wearer = 0; wearer < WEARERS; wearer++)
	{
		g_iProp[wearer] = INVALID_ENT_REFERENCE;
		g_iProps[wearer] = 0;
	}
	int prop = -1;
	while ((prop = FindEntityByClassname(prop, "prop_dynamic*")) != -1)
	{
		int owner = GetEntPropEnt(prop, Prop_Send, "m_hOwnerEntity");
		for (int wearer = 0; wearer < WEARERS && owner > 0; wearer++)
		{
			if (g_iBot[wearer] == owner)
			{
				g_iProp[wearer] = EntIndexToEntRef(prop);
				g_iProps[wearer]++;
			}
		}
	}
}

bool Snapshots(int wearer)
{
	return g_iLost == 0 && g_iSnaps[FRIEND] > 10 && g_iSnaps[ENEMY] > 10 && g_iSnaps[wearer] > 10;
}

/** The Soldier leans forward: his back, with a flat model on it, is up to 2 units in front of his feet. */
#define LEAN 3.0

/** bb_judge <name>: each wearer has the one of their slot on the back, and the two others were sent it since bb_watch. */
Action Command_Judge(int args)
{
	char name[32];
	GetCmdArg(1, name, sizeof(name));
	for (int who = 0; who < WEARERS; who++)
	{
		if (!Here(who))
		{
			Judge(false, "%s: the %s is gone", name, g_sClasses[who + 1]);
			continue;
		}
		int bot = g_iBot[who], prop = EntRefToEntIndex(g_iProp[who]), row = 0;
		while (row < WEARERS - 1 && !StrEqual(g_sSlugs[row], g_sSlot[bot]))
		{
			row++;
		}
		if (prop <= MaxClients)
		{
			Judge(false, "%s: %s on the %s: nothing is there (alive: %d)", name, g_sSlot[bot], g_sClasses[who + 1], IsPlayerAlive(bot));
			continue;
		}
		char model[PLATFORM_MAX_PATH];
		GetEntPropString(prop, Prop_Data, "m_ModelName", model, sizeof(model));
		int parent = GetEntPropEnt(prop, Prop_Data, "m_hMoveParent"), at = GetEntProp(prop, Prop_Send, "m_iParentAttachment");
		int flag = LookupEntityAttachment(bot, ATTACHMENT);
		float place[3];
		Place(bot, prop, flag, place);
		bool drawn = (GetEntProp(prop, Prop_Send, "m_fEffects") & 32) == 0;
		Judge(g_iProps[who] == 1 && StrEqual(model, g_sModels[row], false) && FileExists(g_sModels[row], true) && drawn && parent == bot && flag != 0 && at == flag
			&& place[0] < LEAN && place[0] > -45.0 && FloatAbs(place[1]) < 25.0 && place[2] > 15.0 && place[2] < 90.0
			&& Snapshots(who) && g_iSent[who][FRIEND] > 10 && g_iSent[who][ENEMY] > 10 && g_iSent[who][who] == 0,
			"%s: %s on the %s: %d there, %s, in the game's files %d, drawn %d, on the player %d, attachment %d of %d, middle %.0f behind, %.0f aside, %.0f up; sent %d of %d to the friend, %d of %d to the enemy, %d of %d to the wearer",
			name, g_sSlot[bot], g_sClasses[who + 1], g_iProps[who], model, FileExists(g_sModels[row], true), drawn, parent == bot, at, flag,
			-place[0], place[1], place[2], g_iSent[who][FRIEND], g_iSnaps[FRIEND], g_iSent[who][ENEMY], g_iSnaps[ENEMY], g_iSent[who][who], g_iSnaps[who]);
	}
	return Plugin_Handled;
}

/** The middle of the model, seen from the feet of the player: in front, to the left, up. */
void Place(int bot, int prop, int flag, float place[3])
{
	float from[3], turn[3], offset[3], local[3], mins[3], maxs[3], feet[3];
	GetEntityAttachment(bot, flag, from, turn);
	GetEntPropVector(prop, Prop_Send, "m_vecOrigin", offset);
	GetEntPropVector(prop, Prop_Send, "m_angRotation", local);
	GetEntPropVector(prop, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(prop, Prop_Send, "m_vecMaxs", maxs);
	GetClientAbsOrigin(bot, feet);
	float scale = GetEntPropFloat(prop, Prop_Send, "m_flModelScale");
	float middle[3];
	for (int i = 0; i < 3; i++)
	{
		middle[i] = (mins[i] + maxs[i]) * 0.5 * scale;
	}
	Turn(middle, local);
	AddVectors(middle, offset, middle);
	Turn(middle, turn);
	AddVectors(middle, from, middle);
	SubtractVectors(middle, feet, place); // everyone looks along x
}

void Turn(float point[3], const float angles[3])
{
	float forwards[3], right[3], up[3], was[3];
	was = point;
	GetAngleVectors(angles, forwards, right, up);
	for (int i = 0; i < 3; i++)
	{
		point[i] = was[0] * forwards[i] - was[1] * right[i] + was[2] * up[i];
	}
}

/**
 * bb_expect <who> <others|own|low|none> <name>: what was sent since bb_watch.
 * others: to the friend and the enemy, not to the wearer. own: to the wearer too. low: not to the friend.
 * none: there is no model.
 */
Action Command_Expect(int args)
{
	int who = Who(1);
	char what[16], name[64];
	GetCmdArg(2, what, sizeof(what));
	GetCmdArg(3, name, sizeof(name));
	int friends = g_iSent[who][FRIEND], enemy = g_iSent[who][ENEMY], own = g_iSent[who][who];
	bool good = Snapshots(who);
	if (StrEqual(what, "none"))
	{
		good = good && g_iProps[who] == 0 && friends + enemy + own == 0;
	}
	else
	{
		good = good && g_iProps[who] == 1 && enemy > 10 && (friends > 10) != StrEqual(what, "low") && (own > 10) == StrEqual(what, "own")
			&& (own == 0 || StrEqual(what, "own")) && (friends == 0 || !StrEqual(what, "low"));
	}
	Judge(good, "%s: %d on the %s, sent %d of %d to the friend, %d of %d to the enemy, %d of %d to the wearer", name, g_iProps[who], g_sClasses[who + 1],
		friends, g_iSnaps[FRIEND], enemy, g_iSnaps[ENEMY], own, g_iSnaps[who]);
	return Plugin_Handled;
}
