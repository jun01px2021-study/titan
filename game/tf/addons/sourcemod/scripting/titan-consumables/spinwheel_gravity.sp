// titan-consumables: the low gravity of Spin the Wheel goes back to normal (titantf/titan#2582).
// TF2 keeps the gravity multiplier only in its own memory: it is no netprop, so GameRules_GetPropFloat
// fails. The game's script functions read and set it. A map's own gravity stays.

/** Runs in this frame, on the world: the wheel itself can be gone already. */
void SpinWheel_ResetGravity()
{
	SetVariantString("if (GetGravityMultiplier() == 0.25) SetGravityMultiplier(1.0)"); // 0.25 is the wheel's low gravity
	AcceptEntityInput(0, "RunScriptCode");
}
