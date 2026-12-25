// pets_tf2: every pet's real size, read from its model once per map, and where there is room for it (titantf/titan#1861).
// Every pet had the same place, 60 units beside its owner, so the big ones stood inside them. The distances are worked
// out in space-pure.sp; a pet that fits in the normal place stays there. One line per map with the biggest ones.

#define SPACE_LISTED    5      // pets in the log line
#define SPACE_FITS      25.0   // a pet that reaches no further has the normal place: no need to read its animations
#define SPACE_SEQ_SIZE  212    // of one animation in a .mdl file (mstudioseqdesc_t)
#define SPACE_SEQ_BOX   32     // where in it the box around the model starts
#define SPACE_SEQ_MOST  1024

#define SPACE_TOP       30.0   // how high a pet is whose model could not be read

static float g_Reach[MAX_PETS + 1];
static float g_Top[MAX_PETS + 1];

/** How far the pet reaches from its middle, at its own scale; 0 when its model could not be read. */
float Space_PetReach(int type)
{
	return g_Reach[type];
}

/** How high the pet reaches above its origin, at its species' size: its title goes there (#1949). */
float Space_PetTop(int type)
{
	return g_Top[type] > 0.0 ? g_Top[type] : SPACE_TOP;
}

/** The nearest this pet may be to this owner now, by the size both have. */
float Space_LeastFor(int client, int type)
{
	float least = Space_Least(g_Reach[type] * Pet_Size(client), GetEntPropFloat(client, Prop_Send, "m_flModelScale"));
	// Its owner can only kick a ball they can run into.
	if ((g_Pet[type].acts & ACT_KICK) && least > ACT_KICK_REACH - 4.0)
		least = ACT_KICK_REACH - 4.0;
	return least;
}

/** OnConfigsExecuted, after the animation names are checked: the size of every pet, and the log line. */
void Space_MeasureAll()
{
	int measured = 0, unread = 0, further = 0;
	int most[SPACE_LISTED];
	for (int type = 1; type <= g_PetCount; type++)
	{
		g_Reach[type] = 0.0;
		g_Top[type] = 0.0;
		if (g_Pet[type].missing)
			continue;
		if (!Measure(type))
		{
			unread++;
			continue;
		}
		measured++;
		if (Space_Grow(Space_Least(g_Reach[type], 1.0)) > 1.0)
			further++;
		int place = type;
		for (int i = 0; i < SPACE_LISTED; i++) // the biggest first
		{
			if (most[i] != 0 && g_Reach[most[i]] >= g_Reach[place])
				continue;
			int other = most[i];
			most[i] = place;
			place = other;
			if (place == 0)
				break;
		}
	}
	char list[512];
	for (int i = 0; i < SPACE_LISTED && most[i] != 0; i++)
	{
		Format(list, sizeof list, "%s%s%s %.0f", list, i == 0 ? "" : ", ", g_Pet[most[i]].name,
			SPACE_NORMAL * Space_Grow(Space_Least(g_Reach[most[i]], 1.0)));
	}
	LogMessage("[pets] distance: %d pets measured, %d not, %d rest further from their owner than %.0f units: %s (once per map)",
		measured, unread, further, SPACE_NORMAL, list);
}

/**
 * The box around the pet's model, from the .mdl file: the one of its idle and moving animations, else the model's own.
 * The model's own is that of its first animation, which can be far too big (the crocodile swims a wide circle in it).
 */
static bool Measure(int type)
{
	File file = OpenFile(g_Pet[type].model, "rb", true);
	if (file == null)
		return false;
	float box[6];
	int count, start;
	bool ok = ReadBox(file, 104, box) && file.Seek(188, SEEK_SET) && file.ReadInt32(count) && file.ReadInt32(start);
	if (ok)
	{
		g_Reach[type] = Reach(type, box);
		g_Top[type] = Top(type, box);
		if (g_Reach[type] > SPACE_FITS && count > 0 && count <= SPACE_SEQ_MOST)
		{
			float own = 0.0, top = 0.0;
			char name[NAME_LEN];
			bool idle = false, walk = false;
			for (int i = 0; i < count && !(idle && walk); i++)
			{
				int at = start + i * SPACE_SEQ_SIZE, label;
				if (!file.Seek(at + 4, SEEK_SET) || !file.ReadInt32(label) || !file.Seek(at + label, SEEK_SET)
					|| file.ReadString(name, sizeof name) < 0)
					break;
				bool isIdle = StrEqual(name, g_Pet[type].animIdle, false), isWalk = StrEqual(name, g_Pet[type].animWalk, false);
				if ((!isIdle && !isWalk) || !ReadBox(file, at + SPACE_SEQ_BOX, box))
					continue;
				idle = idle || isIdle;
				walk = walk || isWalk;
				float reach = Reach(type, box);
				if (reach > own)
					own = reach;
				if (Top(type, box) > top)
					top = Top(type, box);
			}
			if (own > 0.0)
				g_Reach[type] = own;
			if (top > 0.0)
				g_Top[type] = top;
		}
	}
	delete file;
	return ok;
}

static bool ReadBox(File file, int at, float box[6])
{
	if (!file.Seek(at, SEEK_SET))
		return false;
	for (int i = 0; i < sizeof box; i++)
	{
		int value;
		if (!file.ReadInt32(value))
			return false;
		box[i] = view_as<float>(value);
		if (!(FloatAbs(box[i]) < 16384.0)) // not a number, or not a size
			return false;
	}
	return true;
}

/** From the pet's middle, which is between its feet for a model with "feet". */
static float Reach(int type, const float box[6])
{
	float scale = g_Pet[type].modelScale > 0.0 ? g_Pet[type].modelScale : 1.0;
	float x = g_Pet[type].hasFeet ? g_Pet[type].feet[0] : 0.0, y = g_Pet[type].hasFeet ? g_Pet[type].feet[1] : 0.0;
	return scale * Space_Reach(box[0] - x, box[1] - y, box[3] - x, box[4] - y);
}

/** Above the pet's origin, or above its feet for a model with "feet", as its place is where those are. */
static float Top(int type, const float box[6])
{
	float scale = g_Pet[type].modelScale > 0.0 ? g_Pet[type].modelScale : 1.0;
	return scale * (box[5] - (g_Pet[type].hasFeet ? g_Pet[type].feet[2] : 0.0));
}

/**
 * How far behind its owner a big pet goes because there is a wall beside them, 0 when it has room beside them.
 * It may come closer there, but not into them.
 */
float Space_Behind(const float owner[3], const float ahead[2], float side, float grow, float least)
{
	float from[3], to[3];
	from = owner;
	from[2] += 48.0;
	to = from;
	to[0] += (ahead[1] * side * MOVE_SIDE - ahead[0] * MOVE_BEHIND) * grow;
	to[1] += (-ahead[0] * side * MOVE_SIDE - ahead[1] * MOVE_BEHIND) * grow;
	if (Acts_Clear(from, to))
		return 0.0;
	float want = SPACE_NORMAL * grow;
	to[0] = from[0] - ahead[0] * want;
	to[1] = from[1] - ahead[1] * want;
	Handle trace = TR_TraceRayFilterEx(from, to, MASK_SOLID_BRUSHONLY, RayType_EndPoint, OnlyWorld);
	float free = want * TR_GetFraction(trace);
	delete trace;
	return free > least ? free : least;
}

/** A place for a new pet, some way from its owner in any direction, and not in them. */
void Space_Near(int client, int type, float pos[3])
{
	float rest = SPACE_NORMAL * Space_Grow(Space_LeastFor(client, type));
	float way = GetRandomFloat(0.0, 2.0 * FLOAT_PI), far = GetRandomFloat(rest, rest + 60.0);
	pos[0] += far * Cosine(way);
	pos[1] += far * Sine(way);
}
