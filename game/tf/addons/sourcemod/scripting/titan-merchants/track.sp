// titan-merchants: the way of the payload cart, and of any train. The spot
// finder keeps clear of the cart where it stands, not of the track ahead of it.

#define TRACK_MAX 512
#define TRACK_CLEAR 224.0 // units: the cart and the players who push it

static float s_From[TRACK_MAX][3];
static float s_To[TRACK_MAX][3];
static int s_Pieces;

/** Every path_track with the way to its next ones. */
void Track_Read()
{
	static const char fields[][] = { "m_pnext", "m_paltpath" };
	s_Pieces = 0;
	int node = -1;
	while (s_Pieces < TRACK_MAX && (node = FindEntityByClassname(node, "path_track")) != -1)
	{
		float from[3];
		GetEntPropVector(node, Prop_Data, "m_vecAbsOrigin", from);
		for (int i = 0; i < sizeof(fields) && s_Pieces < TRACK_MAX; i++)
		{
			int next = HasEntProp(node, Prop_Data, fields[i]) ? GetEntPropEnt(node, Prop_Data, fields[i]) : -1;
			if (next == -1 && i > 0)
			{
				continue;
			}
			s_From[s_Pieces] = from;
			if (next == -1)
			{
				s_To[s_Pieces] = from; // the end of the track
			}
			else
			{
				GetEntPropVector(next, Prop_Data, "m_vecAbsOrigin", s_To[s_Pieces]);
			}
			s_Pieces++;
		}
	}
}

/** Would a cart come past here? */
bool Track_Near(const float at[3])
{
	for (int i = 0; i < s_Pieces; i++)
	{
		if (Merchants_LineDistance(at, s_From[i], s_To[i]) < TRACK_CLEAR)
		{
			return true;
		}
	}
	return false;
}
