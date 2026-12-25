// buildinghats: where the hats a player has equipped stand on each building and level (titantf/titan#1998).

/** Where hats stand on a building, measured from an attachment of its model; `width` as MiniHat_Place takes it. */
enum struct SetStand
{
	char attachment[16];
	float at[3];
	float width;
	float turn;
}

/** Measured on TF2's own models; a dispenser's hat looks at the one who built it. */
void Stand_Find(HatKind kind, int level, SetStand stand)
{
	strcopy(stand.attachment, sizeof(stand.attachment), "build_point_0");
	if (kind == Hat_Sentry)
	{
		if (level >= 3) // on the rocket pod
		{
			strcopy(stand.attachment, sizeof(stand.attachment), "rocket_r");
			SetStandAt(stand, -9.9, 0.0, 4.9, 13.0, 0.0);
		}
		else if (level == 2)
		{
			SetStandAt(stand, 4.6, 0.0, 2.4, 12.0, 0.0);
		}
		else
		{
			SetStandAt(stand, 6.2, -0.5, -1.6, 11.0, 0.0);
		}
	}
	else if (kind == Hat_Dispenser)
	{
		if (level >= 3)
		{
			SetStandAt(stand, 0.0, 0.5, 19.0, 13.0, 180.0);
		}
		else
		{
			SetStandAt(stand, 0.0, -1.5, 11.1, 12.0, 180.0);
		}
	}
	else
	{
		SetStandAt(stand, 0.0, -20.0, 12.9, 9.0, 0.0); // on the side, not where players stand
	}
}

static void SetStandAt(SetStand stand, float x, float y, float z, float width, float turn)
{
	stand.at[0] = x;
	stand.at[1] = y;
	stand.at[2] = z;
	stand.width = width;
	stand.turn = turn;
}
