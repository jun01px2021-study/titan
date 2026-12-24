// titan-hud: who sees the title over a head (overhead.sp): the wearer only from
// outside, others within range, not from so close that it fills their screen
// (#1615), and never a spectator watching through the wearer's eyes. The title a
// disguised Spy copies is only for the enemy team (#1841).

/** The wearer sees their own title only from outside: third person or a taunt. */
static bool Overhead_ThirdPerson(int client)
{
	return GetEntProp(client, Prop_Send, "m_nForceTauntCam") != 0
		|| TF2_IsPlayerInCondition(client, TFCond_Taunting);
}

/** `viewer` spectates `owner` in first person (the title would sit in their view). */
static bool Overhead_InEyes(int viewer, int owner)
{
	return !IsPlayerAlive(viewer)
		&& GetEntProp(viewer, Prop_Send, "m_iObserverMode") == OBS_MODE_IN_EYE
		&& GetEntPropEnt(viewer, Prop_Send, "m_hObserverTarget") == owner;
}

/** `viewer` may see the title of `owner`, `distance` (squared) units away. */
bool OverheadView_Sees(int owner, int viewer, float distance)
{
	if (Titan_DisguiseOn(owner) && !Titan_DisguiseSentTo(owner, viewer))
	{
		return false;
	}
	if (viewer == owner)
	{
		return Overhead_ThirdPerson(owner);
	}
	return distance <= OVERHEAD_RANGE * OVERHEAD_RANGE
		&& (distance >= OVERHEAD_CLOSE * OVERHEAD_CLOSE || !IsPlayerAlive(viewer))
		&& !Overhead_InEyes(viewer, owner);
}

/** `text` floats over `owner`'s head for `viewer` now, so the aim text leaves it out (#1615). */
bool Overhead_ShowsTo(int owner, int viewer, const char[] text)
{
	return g_bOverheadShown[owner] && g_bOverheadNear[owner][viewer] && EntRefToEntIndex(g_iOverhead[owner]) > MaxClients
		&& StrEqual(g_sOverheadText[owner], text, false);
}
