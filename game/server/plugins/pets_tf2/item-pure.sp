// pets_tf2: the numbers of a pet that is an item (titantf/titan#1608): its size, its personality, its hop, and where
// its title and its Unusual effect go (#1949). Only numbers in here, no game calls: scripts/game/pets-items.test.ts
// runs this file as it is. Calm is how every pet always was, so a pet that is no item keeps every distance and every
// pause it had.

#define SIZE_MIN 80  // percent, for a species without "size_min" and "size_max"
#define SIZE_MAX 125
#define BABY_SIZE 0.8 // times the size it will have

#define MOOD_CALM 0
#define MOOD_PLAYFUL 1
#define MOOD_SHY 2
#define MOOD_BRAVE 3
#define MOOD_LAZY 4
#define MOOD_CURIOUS 5

#define ITEM_HOPS 3.0     // little hops of a pet that eats without an animation for it
#define ITEM_HOP_TIME 0.4 // seconds of one
#define ITEM_HOP_HIGH 8.0 // units

#define TITLE_TEXT 6.0     // text size of the title over the smallest pet
#define TITLE_TEXT_MAX 14.0
#define TITLE_GAP 5.0      // units between a pet and its title
#define TITLE_LIGHT 0.18   // a darker title cannot be read on a dark wall
#define EFFECT_LOW 4.0     // units above the floor at which an effect stays, however far down its own shape puts it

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

/** The size of a baby (#2017): a fifth smaller than it will be, but never under the `least` percent of its species. */
stock float Item_Baby(float size, int least)
{
	float small = size * BABY_SIZE, floor = float(least) / 100.0;
	return small > floor ? small : floor;
}

/** Days in a year, by the calendar. */
stock int Age_YearDays(int year)
{
	return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 ? 366 : 365;
}

/** Days in month 1 to 12. */
stock int Age_MonthDays(int month, int year)
{
	if (month == 2)
		return Age_YearDays(year) - 337;
	return month == 4 || month == 6 || month == 9 || month == 11 ? 30 : 31;
}

/** The date `days` days after 1 January 1970, as the number YYYYMMDD. */
stock int Age_Date(int days)
{
	int year = 1970, month = 1, left = days;
	while (left >= Age_YearDays(year))
	{
		left -= Age_YearDays(year);
		year++;
	}
	while (left >= Age_MonthDays(month, year))
	{
		left -= Age_MonthDays(month, year);
		month++;
	}
	return year * 10000 + month * 100 + left + 1;
}

/** Whole years from one day to another, both counted from 1970: a year is full on the birthday. */
stock int Age_Years(int born, int today)
{
	return RoundToFloor(float(Age_Date(today) - Age_Date(born)) / 10000.0);
}

/** Units of `unit` seconds left, a begun one counts whole; 0 when the time is over. */
stock int Wait_Left(int until, int now, int unit)
{
	return until > now ? RoundToFloor(float(until - now - 1) / float(unit)) + 1 : 0;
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

/** The text size of a title over a pet that is `top` units high before its own size; `size` is that size (Item_Size). */
stock float Title_Text(float top, float size)
{
	float text = TITLE_TEXT + top * 0.04;
	return (text > TITLE_TEXT_MAX ? TITLE_TEXT_MAX : text) * size;
}

/** Units from the origin of the pet to the line of its title. */
stock float Title_High(float top, float size)
{
	return top * size + TITLE_GAP;
}

/** Where the point of an Unusual effect goes that would be at `height`: never under the floor, which is at `ground`. */
stock float Effect_High(float height, float ground)
{
	float least = ground + EFFECT_LOW;
	return height > least ? height : least;
}

/** How light a colour looks, 0.0 to 1.0. */
stock float Title_Light(int red, int green, int blue)
{
	return (0.2126 * float(red * red) + 0.7152 * float(green * green) + 0.0722 * float(blue * blue)) / 65025.0;
}

/** One of the three numbers of a colour, a step nearer to white. */
stock int Title_Lighter(int part)
{
	return part + RoundToFloor(float(255 - part) / 5.0 + 0.8);
}
