// titan-server: values TF2 cannot send to players (#1580).
//
// Every network value has a fixed range. Outside it the engine sends the
// nearest value it can and writes a console line, again in every snapshot in
// which the entity changed: one fast pipe is about 100 lines, a giant robot 66
// a second. Our x10 and x1000 weapons, the plugins and the Machine Attacks
// robots made up to 900 000 lines a day, which pushed the useful log out.
//
// Players already get the capped value, so this module writes a value that fits
// first. Nothing in the game changes: not the flight of a projectile, the
// damage, the clip, the reload time or where a giant's eyes are.
// - m_vInitialVelocity of a projectile (3000 per axis) only tells the player's
//   game where a new projectile came from. All axes shrink together, so the
//   direction stays right (the engine caps each axis alone and bends it).
// - m_flPlaybackRate of the hands (-4 to 12) is the speed of the reload and
//   shoot animation, not of the reload itself.
// - the ammo shown to a Medic (500) stays 500 while the real count is higher:
//   TF2 writes one line, then waits until the count fits again.
// - m_angEyeAngles[0] (-90 to 90) is the copy of a player's pitch that others
//   see. Some robots look up with 359 instead of -1, which was sent as 90: they
//   seemed to look at the ground. Now it is sent as -1.
// - the eye height of a giant (256) is capped only while the snapshot is made
//   and put back before the next frame: shots and sight need the real height.

static float s_fNetEyeHeight[MAXPLAYERS + 1];  // the real eye height while 256 stands in for it, 0 = not swapped
static bool s_bNetEyeHooked[MAXPLAYERS + 1];
static bool s_bNetEyeSwapped;                  // somebody's is swapped
static int s_iMedicAmmoWeapon[MAXPLAYERS + 1]; // the weapon whose ammo TF2 capped for Medics, 0 = none
static MedicAmmo s_MedicAmmo[MAXPLAYERS + 1];  // which of its numbers was too high

void NetLimits_Init()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			NetLimits_OnClientPutInServer(client);
		}
	}
}

void NetLimits_OnClientPutInServer(int client)
{
	s_fNetEyeHeight[client] = 0.0;
	s_bNetEyeHooked[client] = false;
	SDKHook(client, SDKHook_PostThinkPost, NetLimits_OnPostThinkPost);
	s_iMedicAmmoWeapon[client] = 0;
}

void NetLimits_OnClientDisconnect(int client)
{
	s_fNetEyeHeight[client] = 0.0;
	s_bNetEyeHooked[client] = false;
}

void NetLimits_OnEntityCreated(int entity, const char[] classname)
{
	if (entity > MaxClients && strncmp(classname, "tf_projectile_", 14) == 0 && HasEntProp(entity, Prop_Send, "m_vInitialVelocity"))
	{
		// The game sets the velocity after this; the first transmit is before the first send.
		SDKHook(entity, SDKHook_SetTransmit, NetLimits_OnProjectileTransmit);
	}
}

public Action NetLimits_OnProjectileTransmit(int entity, int client)
{
	SDKUnhook(entity, SDKHook_SetTransmit, NetLimits_OnProjectileTransmit);
	float velocity[3];
	GetEntPropVector(entity, Prop_Send, "m_vInitialVelocity", velocity);
	if (NetLimits_FitVelocity(velocity))
	{
		SetEntPropVector(entity, Prop_Send, "m_vInitialVelocity", velocity);
	}
	return Plugin_Continue;
}

/** After the player's weapons ran this tick, before the snapshot. */
public void NetLimits_OnPostThinkPost(int client)
{
	NetLimits_FitHands(client);

	float pitch = GetEntPropFloat(client, Prop_Send, "m_angEyeAngles[0]");
	float fitted = NetLimits_FitPitch(pitch);
	if (fitted != pitch)
	{
		SetEntPropFloat(client, Prop_Send, "m_angEyeAngles[0]", fitted);
	}

	bool giant = GetEntPropFloat(client, Prop_Send, "m_vecViewOffset[2]") > NETLIMIT_EYE_HEIGHT;
	if (giant == s_bNetEyeHooked[client])
	{
		return;
	}
	s_bNetEyeHooked[client] = giant;
	if (giant)
	{
		SDKHook(client, SDKHook_SetTransmit, NetLimits_OnGiantTransmit);
	}
	else
	{
		SDKUnhook(client, SDKHook_SetTransmit, NetLimits_OnGiantTransmit);
	}
}

static void NetLimits_FitHands(int client)
{
	for (int i = 0; i < 2; i++)
	{
		int hands = GetEntPropEnt(client, Prop_Data, "m_hViewModel", i);
		if (hands == -1)
		{
			continue;
		}
		float rate = GetEntPropFloat(hands, Prop_Send, "m_flPlaybackRate");
		float fitted = NetLimits_FitRate(rate);
		if (fitted != rate)
		{
			SetEntPropFloat(hands, Prop_Send, "m_flPlaybackRate", fitted);
		}
	}
}

/**
 * CTFPlayer::TFPlayerThink sends the active weapon's ammo to the player's
 * healers, at most every 0.25 s, when it differs from the last number it sent.
 * Above 500 it warns, sends 500 and remembers that 500, so it warns again each
 * 0.25 s for as long as the heal lasts. Let it do that once, then move its next
 * send away while the ammo stays above 500: the Medic keeps seeing 500, as before.
 *
 * What it reads (clip or ammo pool) depends on the weapon's maximum clip, which
 * a plugin cannot see: a minigun can have a clip number too. The 500 it just
 * sent tells which one it was.
 *
 * Neither field has a netprop of its own: m_nActiveWpnClipPrev (uint16) and
 * m_flNextClipSendTime (float) come right after m_nActiveWpnClip (tf_player.h).
 * This runs before the player's command, so before that think.
 */
void NetLimits_OnPlayerRunCmd(int client)
{
	static int offset, tickOffset;
	if (offset == 0)
	{
		offset = FindSendPropInfo("CTFPlayer", "m_nActiveWpnClip");
		tickOffset = FindSendPropInfo("CTFPlayer", "m_nTickBase");   // only a netprop, not in the data map
	}
	if (offset <= 0 || tickOffset <= 0 || !IsPlayerAlive(client))
	{
		s_iMedicAmmoWeapon[client] = 0;
		return;
	}
	// The clock of the player's command, which the think uses.
	float now = GetEntData(client, tickOffset) * GetTickInterval();
	if (s_iMedicAmmoWeapon[client] != 0)
	{
		if (NetLimits_MedicAmmoStays(client))
		{
			SetEntDataFloat(client, offset + 4, now + NETLIMIT_AMMO_HOLD);
			return;
		}
		s_iMedicAmmoWeapon[client] = 0;
		SetEntDataFloat(client, offset + 4, now);   // the Medic gets the new number at once
		return;
	}
	if ((GetEntData(client, offset, 2) & 0xFFFF) != NETLIMIT_AMMO || (GetEntData(client, offset + 2, 2) & 0xFFFF) != NETLIMIT_AMMO)
	{
		return;
	}
	// Only a 500 of this moment. Any other value: an old 500, or not the field we expect.
	float wait = GetEntDataFloat(client, offset + 4) - now;
	if (!(wait > 0.0 && wait <= NETLIMIT_AMMO_SENT))
	{
		return;
	}
	int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	if (weapon == -1)
	{
		return;
	}
	int clip, pool;
	NetLimits_ReadAmmo(client, weapon, clip, pool);
	s_MedicAmmo[client] = NetLimits_MedicAmmo(clip, pool);
	if (s_MedicAmmo[client] != MedicAmmo_Fits && !TF2_IsPlayerInCondition(client, TFCond_Disguised))
	{
		s_iMedicAmmoWeapon[client] = EntIndexToEntRef(weapon);
	}
}

/** Same weapon in the hands, no disguise, and still more than 500? */
static bool NetLimits_MedicAmmoStays(int client)
{
	int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	if (weapon == -1 || EntIndexToEntRef(weapon) != s_iMedicAmmoWeapon[client] || TF2_IsPlayerInCondition(client, TFCond_Disguised))
	{
		return false;
	}
	int clip, pool;
	NetLimits_ReadAmmo(client, weapon, clip, pool);
	return (s_MedicAmmo[client] == MedicAmmo_Clip ? clip : pool) > NETLIMIT_AMMO;
}

static void NetLimits_ReadAmmo(int client, int weapon, int &clip, int &pool)
{
	// Prop_Data: the netprops are too narrow for counts like these.
	clip = GetEntProp(weapon, Prop_Data, "m_iClip1");
	int ammoType = GetEntProp(weapon, Prop_Data, "m_iPrimaryAmmoType");
	pool = ammoType >= 0 && ammoType < GetEntPropArraySize(client, Prop_Data, "m_iAmmo") ? GetEntProp(client, Prop_Data, "m_iAmmo", _, ammoType) : 0;
}

/** Called for each player who gets this giant in the snapshot; the first call swaps. */
public Action NetLimits_OnGiantTransmit(int client, int viewer)
{
	float height = GetEntPropFloat(client, Prop_Send, "m_vecViewOffset[2]");
	if (height > NETLIMIT_EYE_HEIGHT)
	{
		s_fNetEyeHeight[client] = height;
		s_bNetEyeSwapped = true;
		SetEntPropFloat(client, Prop_Send, "m_vecViewOffset[2]", NETLIMIT_EYE_HEIGHT);
	}
	return Plugin_Continue;
}

/** Start of the next frame, before any player or robot runs: the real eye heights come back. */
void NetLimits_RestoreEyes()
{
	if (!s_bNetEyeSwapped)
	{
		return;
	}
	s_bNetEyeSwapped = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_fNetEyeHeight[client] == 0.0)
		{
			continue;
		}
		// Anything else than 256: the game set a new height in between, keep that.
		if (IsClientInGame(client) && GetEntPropFloat(client, Prop_Send, "m_vecViewOffset[2]") == NETLIMIT_EYE_HEIGHT)
		{
			SetEntPropFloat(client, Prop_Send, "m_vecViewOffset[2]", s_fNetEyeHeight[client]);
		}
		s_fNetEyeHeight[client] = 0.0;
	}
}
