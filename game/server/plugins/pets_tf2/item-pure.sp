// pets_tf2: the numbers of a pet that is an item (titantf/titan#1608): its size, its personality and its hop. Only
// numbers in here, no game calls: scripts/game/pets-items.test.ts runs this file as it is. Calm is how every pet
// always was, so a pet that is no item keeps every distance and every pause it had.

#define SIZE_MIN 80  // percent, for a species without "size_min" and "size_max"
#define SIZE_MAX 125

#define MOOD_CALM 0
#define MOOD_PLAYFUL 1
#define MOOD_SHY 2
#define MOOD_BRAVE 3
#define MOOD_LAZY 4
#define MOOD_CURIOUS 5

#define ITEM_HOPS 3.0     // little hops of a pet that eats without an animation for it
#define ITEM_HOP_TIME 0.4 // seconds of one
#define ITEM_HOP_HIGH 8.0 // units

/** The size of an item, 1.0 = as its species is; `least` and `most` are the limits of the species in percent. */
stock float Item_Size(int percent, int least, int most)
{
	if (percent <= 0)
		return 1.0;
	int size = percent;
	if (size < least)
		size = least;
	if (size > most)
		size = most;
	return float(size) / 100.0;
}

/** Times the pause between two idle moments. */
stock float Mood_Rest(int mood)
{
	switch (mood)
	{
		case MOOD_PLAYFUL: return 0.5;
		case MOOD_SHY: return 1.3;
		case MOOD_BRAVE: return 0.9;
		case MOOD_LAZY: return 2.0;
		case MOOD_CURIOUS: return 0.6;
	}
	return 1.0;
}

/** Times how far it lets its owner go before it follows. */
stock float Mood_Start(int mood)
{
	switch (mood)
	{
		case MOOD_PLAYFUL: return 0.8;
		case MOOD_SHY: return 0.75;
		case MOOD_BRAVE: return 1.2;
		case MOOD_LAZY: return 1.5;
		case MOOD_CURIOUS: return 1.1;
	}
	return 1.0;
}

/**
 * Units it rests further behind its owner than others, below 0 = ahead of them. For a big shy pet that grows as slowly
 * as the way it may lag (Space_Slack), or it would be too far away to rest. A brave one is as far ahead as others are behind.
 */
stock float Mood_Back(int mood, float grow)
{
	switch (mood)
	{
		case MOOD_SHY: return MOVE_BEHIND * Space_Slack(grow);
		case MOOD_BRAVE: return MOVE_BEHIND * grow * -2.0;
	}
	return 0.0;
}

/** Times how far off it may look before it turns to its owner's direction. */
stock float Mood_Face(int mood)
{
	switch (mood)
	{
		case MOOD_PLAYFUL: return 0.6;
		case MOOD_SHY: return 2.0;
		case MOOD_LAZY: return 1.8;
		case MOOD_CURIOUS: return 0.4;
	}
	return 1.0;
}

/** Units above its place, `seconds` after it began to eat. */
stock float Item_Hop(float seconds)
{
	if (seconds <= 0.0 || seconds >= ITEM_HOPS * ITEM_HOP_TIME)
		return 0.0;
	return ITEM_HOP_HIGH * FloatAbs(Sine(3.1416 * seconds / ITEM_HOP_TIME));
}
