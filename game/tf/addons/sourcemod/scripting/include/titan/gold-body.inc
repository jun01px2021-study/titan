// The shade of our gold bodies (titantf/titan#1659): the Golden skin of a player (titan-cosmetics) and
// the gold robots of titan-mvm wear the same material, gold2.vmt, which on its own is brighter than
// TF2's Australium weapons. This render colour takes it down to the Australium gold: it darkens the
// metal and leaves the highlights. A colour is no file, so every player sees it, also one who
// downloaded the material before. Picked from calculated pictures next to four Australium weapons in
// the light of five maps.
#if defined _titan_gold_body_included
 #endinput
#endif
#define _titan_gold_body_included

#define TITAN_GOLD_BODY_R 105
#define TITAN_GOLD_BODY_G 95
#define TITAN_GOLD_BODY_B 255

/** Gives a body in the gold material its shade. */
stock void Titan_GoldBodyColor(int entity, int alpha = 255)
{
	SetEntityRenderColor(entity, TITAN_GOLD_BODY_R, TITAN_GOLD_BODY_G, TITAN_GOLD_BODY_B, alpha);
}

/** The shade goes with the gold body, any other colour stays: `on` puts it on a white body, off makes it white again. */
stock void Titan_GoldBodyShade(int entity, bool on)
{
	int r, g, b, a;
	GetEntityRenderColor(entity, r, g, b, a);
	if (on && r == 255 && g == 255 && b == 255)
	{
		Titan_GoldBodyColor(entity, a);
	}
	else if (!on && r == TITAN_GOLD_BODY_R && g == TITAN_GOLD_BODY_G && b == TITAN_GOLD_BODY_B)
	{
		SetEntityRenderColor(entity, 255, 255, 255, a);
	}
}
