// titan-hud: the pure rules of Unusual title effects (#1449, unusual.sp):
// reading the effect the server sends, where it goes (unusual_data.sp), and
// which effects one player sees. Tested by tests/hud-unusual.sp. pets_tf2 reads
// this file too, for Unusual pets (#1949).

#define UNUSUAL_NONE   0
#define UNUSUAL_HAT    1
#define UNUSUAL_TAUNT  2
#define UNUSUAL_WEAPON 3

#define UNUSUAL_SYSTEM_LEN 64
/** For a taunt effect newer than unusual_data.sp: most stand on their point, about this far below their middle. */
#define UNUSUAL_TAUNT_DROP 40.0
/** The middle of the letters above their line, per unit of text size. */
#define UNUSUAL_TEXT_MIDDLE 0.4
/** An effect already shown counts as this much nearer, so two at the same distance do not take turns. */
#define UNUSUAL_KEEP 0.8

/**
 * An effect as the snapshot has it, "<hat|taunt|weapon> <particle system>"
 * (contracts/unusual-effect-list.ts unusualGameSpec): its kind, and the
 * system in `system`. UNUSUAL_NONE for "" and for anything else.
 */
int Unusual_Parse(const char[] spec, char[] system, int maxlen)
{
	system[0] = '\0';
	int space = FindCharInString(spec, ' ');
	if (space <= 0)
	{
		return UNUSUAL_NONE;
	}
	int kind = UNUSUAL_NONE;
	if (strncmp(spec, "hat ", 4) == 0)
	{
		kind = UNUSUAL_HAT;
	}
	else if (strncmp(spec, "taunt ", 6) == 0)
	{
		kind = UNUSUAL_TAUNT;
	}
	else if (strncmp(spec, "weapon ", 7) == 0)
	{
		kind = UNUSUAL_WEAPON;
	}
	int length = strlen(spec[space + 1]);
	if (kind == UNUSUAL_NONE || length == 0 || length >= maxlen)
	{
		return UNUSUAL_NONE;
	}
	for (int i = space + 1; spec[i] != '\0'; i++)
	{
		if (!IsCharAlpha(spec[i]) && !IsCharNumeric(spec[i]) && spec[i] != '_')
		{
			return UNUSUAL_NONE;
		}
	}
	strcopy(system, maxlen, spec[space + 1]);
	return kind;
}

/**
 * How far the point of an effect goes from the middle of what it plays around,
 * so that the effect's own middle is there (#1725): below 0 for one that stands
 * on its point, 0 for a flat one. In game units at every player size: a
 * particle system does not grow with the player.
 */
float Unusual_Offset(int kind, const char[] system)
{
	for (int i = 0; i < sizeof(g_sUnusualSystems); i++)
	{
		if (StrEqual(g_sUnusualSystems[i], system))
		{
			return g_flUnusualOffsets[i];
		}
	}
	return kind == UNUSUAL_TAUNT ? -UNUSUAL_TAUNT_DROP : 0.0;
}

/**
 * Where the point of an effect with this Unusual_Offset goes for a title whose
 * line is at `height` with text size `size`. For anything else (an icon, a
 * gravestone) `height` is its middle and `size` 0.0.
 */
float Unusual_Height(float offset, float height, float size)
{
	return height + UNUSUAL_TEXT_MIDDLE * size + offset;
}

/**
 * The slots of the gravestones' effects start at `first`, two a stone: the one
 * at the stone, then the one around its message.
 */
stock int Unusual_StoneSlot(int first, int stone, bool message)
{
	return first + stone * 2 + (message ? 1 : 0);
}

stock int Unusual_StoneOf(int first, int slot)
{
	return (slot - first) / 2;
}

stock bool Unusual_IsMessage(int first, int slot)
{
	return (slot - first) % 2 == 1;
}

/**
 * The at most `limit` nearest of `count` effects, in `shown`. `distance` is
 * squared, below 0 for one this player may not see. `shown` comes in as it was.
 */
void Unusual_Nearest(const float[] distance, bool[] shown, int count, int limit)
{
	bool[] picked = new bool[count];
	for (int n = 0; n < limit; n++)
	{
		int best = -1;
		float bestDistance;
		for (int i = 0; i < count; i++)
		{
			if (picked[i] || distance[i] < 0.0)
			{
				continue;
			}
			float d = shown[i] ? distance[i] * UNUSUAL_KEEP : distance[i];
			if (best == -1 || d < bestDistance)
			{
				best = i;
				bestDistance = d;
			}
		}
		if (best == -1)
		{
			break;
		}
		picked[best] = true;
	}
	for (int i = 0; i < count; i++)
	{
		shown[i] = picked[i];
	}
}
