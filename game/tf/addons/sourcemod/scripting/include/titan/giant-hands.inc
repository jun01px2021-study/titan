// A giant's weapon in a player's hands (titantf/titan#1422): while it is out,
// the player's hands grow until the weapon has the size it had on the giant.
//
// Only the player's m_flHandScale is written. Clients scale the hand bones and
// everything under them by it, the bone that carries the weapon included, so
// hands and weapon grow together for everyone who sees the player. The server
// uses it for looks only: damage, reach, hitboxes and movement stay the same.
// First person stays normal: a view model has no networked size, and it is
// drawn from the eye, where a bigger model would look the same anyway.
//
// The game moves m_flHandScale back to the player's own size on every think,
// so it is written after each PostThink, only for players who carry a giant's
// weapon. "Own size" is what the hands were before (Titan+ resize, Inflatable
// Hands), and hands already bigger than the weapon needs stay as they are.
#if defined _titan_giant_hands_included
 #endinput
#endif
#define _titan_giant_hands_included

#include <sdktools>
#include <sdkhooks>
#include <titan/giant>

enum TitanHandsState
{
	/** The weapon is not out: the hands are the player's own. */
	TitanHands_Own = 0,
	/** It just came out: one think later, so another plugin's giant weapon put its size back first. */
	TitanHands_Due,
	/** The hands have the weapon's size. */
	TitanHands_Giant
};

static int s_iHandsWeapon[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
static bool s_bHandsHooked[MAXPLAYERS + 1];
static bool s_bHandsLog[MAXPLAYERS + 1];
static float s_fHandsWeaponScale[MAXPLAYERS + 1];
static float s_fHandsOwn[MAXPLAYERS + 1];
static float s_fHandsSet[MAXPLAYERS + 1];
static TitanHandsState s_HandsState[MAXPLAYERS + 1];

/**
 * The player carries a giant's `weapon` (its size `scale`): their hands grow
 * whenever it is out. A weapon of normal size does nothing. `picked`: just
 * taken, so the server log gets one line when the size goes on and one when
 * it comes off.
 */
stock void TitanHands_Carry(int client, int weapon, float scale, bool picked)
{
	TitanHands_Forget(client);
	if (scale <= 1.0)
	{
		return;
	}
	s_iHandsWeapon[client] = EntIndexToEntRef(weapon);
	s_fHandsWeaponScale[client] = scale;
	s_bHandsLog[client] = picked;
	s_bHandsHooked[client] = SDKHookEx(client, SDKHook_PostThinkPost, TitanHands_OnPostThink);
}

/** The hands go back to the player's own size now; they grow again when the weapon is out again. */
stock void TitanHands_Rest(int client)
{
	if (s_HandsState[client] == TitanHands_Giant && IsClientInGame(client))
	{
		SetEntPropFloat(client, Prop_Send, "m_flHandScale", s_fHandsOwn[client]);
		if (s_bHandsLog[client])
		{
			s_bHandsLog[client] = false;
			LogMessage("giant weapon size off \"%L\": hands back to %.2f", client, s_fHandsOwn[client]);
		}
	}
	s_HandsState[client] = TitanHands_Own;
}

/** The player no longer carries the weapon (lost, map end, disconnect, plugin end). */
stock void TitanHands_Forget(int client)
{
	if (client < 1 || client > MaxClients)
	{
		return;
	}
	TitanHands_Rest(client);
	if (s_bHandsHooked[client] && IsClientInGame(client))
	{
		SDKUnhook(client, SDKHook_PostThinkPost, TitanHands_OnPostThink);
	}
	s_bHandsHooked[client] = false;
	s_iHandsWeapon[client] = INVALID_ENT_REFERENCE;
}

public void TitanHands_OnPostThink(int client)
{
	int weapon = EntRefToEntIndex(s_iHandsWeapon[client]);
	if (weapon == INVALID_ENT_REFERENCE)
	{
		TitanHands_Forget(client);
		return;
	}
	if (!IsPlayerAlive(client) || GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") != weapon)
	{
		TitanHands_Rest(client);
		return;
	}
	if (s_HandsState[client] == TitanHands_Own)
	{
		s_HandsState[client] = TitanHands_Due;
		return;
	}
	float hands = GetEntPropFloat(client, Prop_Send, "m_flHandScale");
	bool first = s_HandsState[client] == TitanHands_Due;
	// Above what was set last: another effect (Inflatable Hands) made them bigger meanwhile.
	if (first || hands > s_fHandsSet[client] + 0.001)
	{
		s_fHandsOwn[client] = hands;
	}
	float body = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	s_fHandsSet[client] = Titan_GiantHandScale(s_fHandsWeaponScale[client], body, s_fHandsOwn[client]);
	SetEntPropFloat(client, Prop_Send, "m_flHandScale", s_fHandsSet[client]);
	s_HandsState[client] = TitanHands_Giant;
	if (first && s_bHandsLog[client])
	{
		LogMessage("giant weapon size on \"%L\": hands %.2f to %.2f (weapon %.2f, body %.2f)",
			client, s_fHandsOwn[client], s_fHandsSet[client], s_fHandsWeaponScale[client], body);
	}
}
