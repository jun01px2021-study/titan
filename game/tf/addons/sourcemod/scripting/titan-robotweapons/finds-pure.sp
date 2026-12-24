// titan-robotweapons: pure rules of the weapons found while playing (#1838).
// The game only counts active play and asks the site once per block of it; the
// site rolls the weapon and keeps the chance, the block length and the finds a
// day. No game state here; tests in tests/robotweapons-finds.sp.

/** Active seconds of a block until the site has said how long one is. */
#define FINDS_BLOCK_SECONDS 600
/** Shortest and longest block the game believes. */
#define FINDS_WAIT_MIN 60
#define FINDS_WAIT_MAX 86400
/** Active seconds until it asks again when the site could not be reached. */
#define FINDS_RETRY_SECONDS 60
/** Stats in the chat line. */
#define FINDS_STATS_MAX 6

/** What the site answered (`outcome` of items.weapon.find). */
enum FindOutcome
{
	FindOutcome_Unknown = 0,
	FindOutcome_Found,
	FindOutcome_Nothing, // the roll missed
	FindOutcome_Cap,     // no more finds today
	FindOutcome_Off,     // turned off on the site
	FindOutcome_Early    // sooner than the site allows: the block still counts
};

/** The active play of one Steam account on this server, kept over map changes. */
enum struct FindTime
{
	/** Active seconds in this block, and of those as each class (1 to 9). */
	int active;
	int asClass[10];
	/** The block is full at this many active seconds. */
	int next;
	/** Seconds the site was asked about, 0 = no question is open. */
	int asked;
	/** UTC day of that question: an answer after midnight is still about it. */
	int askedDay;
	/** UTC day on which the site said there are no more finds, 0 = never. */
	int capDay;
}

FindOutcome Finds_OutcomeOf(const char[] name)
{
	static const char names[][] = { "", "found", "nothing", "cap", "off", "early" };
	for (int i = 1; i < sizeof(names); i++)
	{
		if (StrEqual(name, names[i]))
		{
			return view_as<FindOutcome>(i);
		}
	}
	return FindOutcome_Unknown;
}

/** Does this moment count as play? On a team, alive, and the player plays, not the server for them. */
bool Finds_IsPlaying(int team, bool alive, bool afk, bool autoplay)
{
	return team > 1 && alive && !afk && !autoplay;
}

void Finds_Reset(FindTime time)
{
	FindTime empty;
	time = empty;
	time.next = FINDS_BLOCK_SECONDS;
}

/** `seconds` more of active play as `classType`. True when the site has to be asked now. */
bool Finds_Add(FindTime time, int seconds, int classType, int day)
{
	if (time.capDay == day)
	{
		return false;
	}
	time.active += seconds;
	if (classType >= 1 && classType <= 9)
	{
		time.asClass[classType] += seconds;
	}
	// An answer that is a whole block late got lost (titan-api was reloaded): ask again.
	bool open = time.asked != 0 && time.active < time.asked + FINDS_BLOCK_SECONDS;
	return !open && time.active >= time.next;
}

/** The site is asked about the play so far. */
void Finds_Asked(FindTime time, int day)
{
	time.asked = time.active;
	time.askedDay = day;
}

/** The class played most in this block, 0 for none. */
int Finds_Class(const FindTime time)
{
	int best = 0;
	for (int i = 1; i <= 9; i++)
	{
		if (time.asClass[i] > (best == 0 ? 0 : time.asClass[best]))
		{
			best = i;
		}
	}
	return best;
}

/** The block length the site gave, within reason; the usual one for no answer. */
int Finds_Wait(int seconds)
{
	if (seconds <= 0)
	{
		return FINDS_BLOCK_SECONDS;
	}
	return seconds < FINDS_WAIT_MIN ? FINDS_WAIT_MIN : (seconds > FINDS_WAIT_MAX ? FINDS_WAIT_MAX : seconds);
}

/** The site did not answer: the block still counts, ask again in a moment. */
void Finds_Failed(FindTime time)
{
	time.asked = 0;
	time.next = time.active + FINDS_RETRY_SECONDS;
}

/**
 * The site answered. A block it took is used up, and what was played while it
 * answered counts for the next one. `left` finds today, -1 when it did not say.
 */
void Finds_Answered(FindTime time, FindOutcome outcome, int waitSeconds, int left)
{
	if (outcome == FindOutcome_Unknown)
	{
		Finds_Failed(time);
		return;
	}
	int asked = time.asked;
	time.asked = 0;
	if (outcome == FindOutcome_Early)
	{
		time.next = asked + Finds_Wait(waitSeconds);
		return;
	}
	time.active = time.active > asked ? time.active - asked : 0;
	for (int i = 0; i < sizeof(FindTime::asClass); i++)
	{
		time.asClass[i] = 0;
	}
	time.next = Finds_Wait(waitSeconds);
	if (outcome == FindOutcome_Cap || (outcome == FindOutcome_Found && left == 0))
	{
		time.active = 0;
		time.capDay = time.askedDay;
	}
}
