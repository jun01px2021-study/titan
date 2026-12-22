// titan-hud: the pure parts of the gravestones (#255), tested by
// tests/test-titan-gravestones.sp: which of the server's few stones a death
// gets, and whether a player aims at a stone.

/**
 * The stone a death of `owner` (userid) gets: their own standing one (one per
 * player), else a free one (owner 0), else the one that would go first.
 */
int Grave_PickSlot(const int[] owners, const float[] until, int count, int owner)
{
	int free = -1;
	int oldest = 0;
	for (int i = 0; i < count; i++)
	{
		if (owners[i] == owner)
		{
			return i;
		}
		if (owners[i] == 0)
		{
			if (free == -1)
			{
				free = i;
			}
		}
		else if (owners[oldest] == 0 || until[i] < until[oldest])
		{
			oldest = i;
		}
	}
	return free != -1 ? free : oldest;
}

/**
 * How far along the view (`eye`, unit vector `dir`) the point `at` lies when
 * the view passes within `radius` of it, or -1.0: behind, beyond `range` or
 * not aimed at.
 */
float Grave_LookDistance(const float eye[3], const float dir[3], const float at[3], float range, float radius)
{
	float to[3];
	SubtractVectors(at, eye, to);
	float along = GetVectorDotProduct(to, dir);
	if (along <= 0.0 || along > range)
	{
		return -1.0;
	}
	float miss = GetVectorDotProduct(to, to) - along * along;
	return miss <= radius * radius ? along : -1.0;
}
