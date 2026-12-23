// titan-seasonal: the pure part of the New Year event (titantf/titan#1243),
// ported from the portfolio room's live mode (new-year.ts): midnight comes
// round the world one time zone at a time, 27 of them, from Kiritimati
// (UTC+14) at 10:00 UTC on 31 December to Baker Island (UTC-12) at 12:00 UTC
// on 1 January, each with a few big cities; and what the show may do (#1540):
// its length, its stages and how much of it one player may be sent at once
// (newyear_show.sp plays it). Unix seconds and UTC only: the
// server's own time zone never matters. Included by titan-seasonal.sp and by
// tests/test-titan-seasonal.sp (`bun run game:test:sm`). Needs <sourcemod> first.

#define NY_FIRST_ZONE    14   // hours ahead of UTC of the first midnight
#define NY_LAST_ZONE     -12  // and of the last
#define NY_ZONES         27
#define NY_COUNT         10   // the countdown before midnight, in seconds
#define NY_HEADS_UP      60   // word of it goes round this long before
#define NY_GREET         30   // "Happy New Year!" on the HUD for this long after midnight
#define NY_SHOW          60   // the show after midnight, in seconds
#define NY_SHOW_BIG      90   // in the big time zones
#define NY_SHOW_LONGEST  120  // and in UTC+8
#define NY_LINGER        15   // the sky clock stays up this long after the show
#define NY_LINGER_MAX    (NY_SHOW_LONGEST + NY_LINGER)
#define NY_OPENING       10   // the show's opening volley, in seconds
#define NY_FINALE        12   // and its finale
#define NY_LIGHT_MIN     240  // between midnights: seconds from one light burst to the next
#define NY_LIGHT_MAX     480
#define NY_LOOKAHEAD     7200 // a midnight further off than this is not "next"

/** Who is at midnight, by whole hours ahead of UTC (14 down to -12), as the clocks stand at the turn of the year. */
static const char g_sNYPlaces[NY_ZONES][] =
{
	"Kiritimati",
	"Auckland|Samoa",
	"Fiji",
	"Sydney|Melbourne",
	"Brisbane|Guam",
	"Tokyo|Seoul",
	"Singapore|Hong Kong|Perth",
	"Bangkok|Jakarta",
	"Dhaka|Bishkek",
	"Karachi|Tashkent|the Maldives",
	"Dubai|Mauritius",
	"Istanbul|Nairobi|Moscow",
	"Cairo|Athens|Johannesburg",
	"Paris|Berlin|Lagos",
	"London|Lisbon|Accra",
	"the Azores|Cape Verde",
	"Nuuk",
	"São Paulo|Buenos Aires",
	"Halifax|Caracas",
	"New York|Toronto|Lima",
	"Chicago|Mexico City",
	"Denver|Calgary",
	"Los Angeles|Vancouver",
	"Anchorage",
	"Honolulu|Tahiti",
	"Pago Pago",
	"Baker Island"
};

/** Days since 1970-01-01 of a civil date (proleptic Gregorian). */
int NY_DaysFromCivil(int year, int month, int day)
{
	if (month <= 2)
	{
		year--;
	}
	int era = (year >= 0 ? year : year - 399) / 400;
	int yoe = year - era * 400;
	int doy = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1;
	int doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
	return era * 146097 + doe - 719468;
}

/** The civil date of a day count since 1970-01-01 (0 or more). */
void NY_CivilFromDays(int days, int &year, int &month, int &day)
{
	int z = days + 719468;
	int era = z / 146097;
	int doe = z - era * 146097;
	int yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
	int doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
	int mp = (5 * doy + 2) / 153;
	day = doy - (153 * mp + 2) / 5 + 1;
	month = mp < 10 ? mp + 3 : mp - 9;
	year = yoe + era * 400 + (month <= 2 ? 1 : 0);
}

/** The UTC year of a unix time. */
int NY_YearOf(int unix)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	return year;
}

/** The year the next fireworks see in: the one coming, or the one that has just begun (portfolio yearNear). */
int NY_YearNear(int unix)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	return month >= 7 ? year + 1 : year;
}

/**
 * The midnight to play or to wait for at `now`: the first, in order round the
 * world, that is not more than `after` seconds gone. False when the turn of
 * the year is more than NY_LOOKAHEAD away. `at` is when (unix), `hours` its
 * zone (hours ahead of UTC), `year` the year it turns.
 */
bool NY_NextMidnight(int now, int &at, int &hours, int &year, int after = NY_LINGER_MAX)
{
	int current = NY_YearOf(now);
	for (int turn = current; turn <= current + 1; turn++)
	{
		int base = NY_DaysFromCivil(turn, 1, 1) * 86400;
		for (int zone = NY_FIRST_ZONE; zone >= NY_LAST_ZONE; zone--)
		{
			int when = base - zone * 3600;
			if (when + after > now)
			{
				if (when - now > NY_LOOKAHEAD)
				{
					return false;
				}
				at = when;
				hours = zone;
				year = turn;
				return true;
			}
		}
	}
	return false;
}

/** A zone's places, `|` separated ("Tokyo|Seoul"); empty for an hour outside 14..-12. */
static void NY_RawPlaces(int hours, char[] out, int maxlen)
{
	if (hours > NY_FIRST_ZONE || hours < NY_LAST_ZONE)
	{
		out[0] = '\0';
		return;
	}
	strcopy(out, maxlen, g_sNYPlaces[NY_FIRST_ZONE - hours]);
}

/** The first big city of a zone ("Tokyo"). */
void NY_FirstPlace(int hours, char[] out, int maxlen)
{
	NY_RawPlaces(hours, out, maxlen);
	int bar = FindCharInString(out, '|');
	if (bar != -1)
	{
		out[bar] = '\0';
	}
}

/** Every place of a zone, "a", "a and b", "a, b and c" (portfolio `listed`). */
void NY_Places(int hours, char[] out, int maxlen)
{
	char raw[96];
	NY_RawPlaces(hours, raw, sizeof(raw));
	char names[4][40];
	int count = ExplodeString(raw, "|", names, sizeof(names), sizeof(names[]));
	out[0] = '\0';
	for (int i = 0; i < count; i++)
	{
		if (i > 0)
		{
			StrCat(out, maxlen, i == count - 1 ? " and " : ", ");
		}
		StrCat(out, maxlen, names[i]);
	}
}

/** "UTC+9", "UTC", "UTC-5". */
void NY_ZoneLabel(int hours, char[] out, int maxlen)
{
	if (hours == 0)
	{
		strcopy(out, maxlen, "UTC");
		return;
	}
	Format(out, maxlen, "UTC%s%d", hours > 0 ? "+" : "", hours);
}

/** "2026-12-31 10:00 UTC". */
void NY_FormatUtc(int unix, char[] out, int maxlen)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	int second = unix % 86400;
	Format(out, maxlen, "%d-%02d-%02d %02d:%02d UTC", year, month, day, second / 3600, second % 3600 / 60);
}

/** Seconds of show for a zone: UTC+8 longest, then the other big ones; MvM gets half. */
int NY_ShowSeconds(int hours, bool mvm)
{
	int seconds = NY_SHOW;
	switch (hours)
	{
		case 8:
		{
			seconds = NY_SHOW_LONGEST;
		}
		case 11, 9, 7, 3, 1, 0, -3, -5, -6, -8:
		{
			seconds = NY_SHOW_BIG;
		}
	}
	return mvm ? seconds / 2 : seconds;
}

enum NyStage
{
	NyStage_Opening,
	NyStage_Steady,
	NyStage_Finale,
	NyStage_Over
}

/** Where a show of `length` seconds stands `since` seconds after midnight. */
NyStage NY_StageAt(int since, int length)
{
	if (since >= length)
	{
		return NyStage_Over;
	}
	if (since >= length - NY_FINALE)
	{
		return NyStage_Finale;
	}
	return since < NY_OPENING ? NyStage_Opening : NyStage_Steady;
}

/** The part of a player's budget a stage may fill. */
int NY_StageBudget(int budget, NyStage stage)
{
	switch (stage)
	{
		case NyStage_Opening:
		{
			return budget * 80 / 100;
		}
		case NyStage_Steady:
		{
			return budget * 40 / 100;
		}
		case NyStage_Finale:
		{
			return budget;
		}
	}
	return 0;
}

/** Small bursts for each player at `left` seconds before midnight: one at ten, four at one. */
int NY_CountBursts(int left)
{
	return left < 1 || left > NY_COUNT ? 0 : 1 + (NY_COUNT - left) / 3;
}

/** 31 December or 1 January, UTC: light bursts between the midnights. */
bool NY_PartyDay(int unix)
{
	int year, month, day;
	NY_CivilFromDays(unix / 86400, year, month, day);
	return (month == 12 && day == 31) || (month == 1 && day == 1);
}

#define NY_BUDGET        1000 // particles of the show one player may have alive at once
#define NY_BUDGET_MVM    350  // on MvM, where the robots take their share already
#define NY_CROWD         8    // more players and robots than this: less for each
#define NY_MAX_INTENSITY 2.0

/**
 * The particles of the show one player may have alive at once (0 = no
 * effects): less with many players or robots, least on MvM, and less again
 * while something else fills the view (`busy`: snow, a victory show).
 */
int NY_Budget(int humans, int bots, bool mvm, bool busy, float intensity)
{
	if (intensity <= 0.0)
	{
		return 0;
	}
	if (intensity > NY_MAX_INTENSITY)
	{
		intensity = NY_MAX_INTENSITY;
	}
	int over = humans + bots - NY_CROWD;
	int percent = over > 0 ? 100 - over * 5 / 2 : 100;
	if (percent < 40)
	{
		percent = 40;
	}
	if (busy)
	{
		percent = percent * 6 / 10;
	}
	return RoundToNearest(float((mvm ? NY_BUDGET_MVM : NY_BUDGET) * percent / 100) * intensity);
}

// The stock TF2 effects of the show. Every one ends by itself: a temp entity
// at a spot in the world cannot be stopped, so a looping system (such as
// utaunt_firework_teamcolor_red: about 1170 particles, for ever) must never be
// listed here. Particles and seconds counted from TF2's own .pcf files.
#define NY_FX            16
#define NY_FX_LIFE_MAX   5.0

#define NY_KIND_BIG      0    // hundreds of units wide: far off and high up
#define NY_KIND_MID      1
#define NY_KIND_SPARK    2    // small: the countdown, tight rooms, a full budget
#define NY_KIND_CONFETTI 3    // with balloons: spawn doors and objectives
#define NY_KIND_RAIN     4    // confetti around a player, and on a kill

static const char g_sNYFx[NY_FX][] =
{
	"eb_tp_normal_bits",                  // a blue and purple ball
	"merasmus_tp_bits",                   // a green ball
	"green_wof_sparks",                   // sparks that rain down
	"ExplosionCore_MidAir_Flare",         // an orange burst
	"mini_fireworks",                     // blue stars trailing gold and magenta
	"utaunt_firework_red_stars3",
	"utaunt_firework_blue_stars3",
	"powerup_supernova_explode_red_spikes",  // a ring
	"powerup_supernova_explode_blue_spikes",
	"tada_sparkleburst",
	"taunt_conga_fireworks01",
	"taunt_conga_fireworks02",
	"bday_confetti",
	"finishline_confetti",
	"bday_confetti_colors",
	"tr_bday_confetti_colors"
};

static const int g_iNYFxKind[NY_FX] =
{
	NY_KIND_BIG, NY_KIND_BIG, NY_KIND_BIG, NY_KIND_BIG,
	NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID, NY_KIND_MID,
	NY_KIND_SPARK, NY_KIND_SPARK,
	NY_KIND_CONFETTI, NY_KIND_CONFETTI,
	NY_KIND_RAIN, NY_KIND_RAIN
};

/** Particles one of them has alive. */
static const int g_iNYFxWeight[NY_FX] =
{
	120, 120, 101, 83,
	211, 240, 240, 100, 100, 64,
	16, 16,
	100, 100,
	32, 32
};

/** Seconds until its last particle is gone. */
static const float g_flNYFxLife[NY_FX] =
{
	2.5, 1.5, 3.0, 2.5,
	3.6, 3.6, 3.6, 1.0, 1.0, 1.8,
	1.5, 1.5,
	5.0, 5.0,
	3.0, 5.0
};

void NY_FxName(int fx, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sNYFx[fx]);
}

int NY_FxKind(int fx)
{
	return g_iNYFxKind[fx];
}

int NY_FxWeight(int fx)
{
	return g_iNYFxWeight[fx];
}

float NY_FxLife(int fx)
{
	return g_flNYFxLife[fx];
}

/** One effect of `kind` with at most `room` particles, by `roll` (0 or more); -1 when none fits. */
int NY_PickFx(int kind, int room, int roll)
{
	int fits[NY_FX];
	int count = 0;
	for (int fx = 0; fx < NY_FX; fx++)
	{
		if (g_iNYFxKind[fx] == kind && g_iNYFxWeight[fx] <= room)
		{
			fits[count++] = fx;
		}
	}
	return count == 0 ? -1 : fits[roll % count];
}

/** Effects alive at `now`, from the times they end. */
int NY_Alive(const float[] ends, int size, float now)
{
	int alive = 0;
	for (int i = 0; i < size; i++)
	{
		if (ends[i] > now)
		{
			alive++;
		}
	}
	return alive;
}

/** Particles alive at `now`. */
int NY_Load(const float[] ends, const int[] weights, int size, float now)
{
	int load = 0;
	for (int i = 0; i < size; i++)
	{
		if (ends[i] > now)
		{
			load += weights[i];
		}
	}
	return load;
}

/** Books an effect in a player's budget; false, and nothing booked, when it does not fit. */
bool NY_Take(float[] ends, int[] weights, int size, float now, int weight, float life, int budget)
{
	if (NY_Load(ends, weights, size, now) + weight > budget)
	{
		return false;
	}
	for (int i = 0; i < size; i++)
	{
		if (ends[i] <= now)
		{
			ends[i] = now + life;
			weights[i] = weight;
			return true;
		}
	}
	return false;
}
