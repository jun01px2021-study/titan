// titan-hud: the title a disguised Spy copies (#1841). Enemies see over the Spy
// the title of the player in the disguise, as it looks over that player: text,
// colours, gradient, size and Unusual effect. The Spy, their team and
// spectators see no title there, as before. When to copy comes from
// include/titan/disguise.inc; overhead.sp draws what is kept here, since its
// readers (overhead-look.sp, overhead-size.sp, unusual.sp) ask here first.
// Each disguise is one log line with what it copied.

enum struct TitleLook
{
	char text[64];
	int rgb[3];
	int mode;                              // TITAN_GRADIENT_*
	int stops[TITAN_GRADIENT_STOPS_MAX];
	int count;
	float period;
	int percent;
	int kind;                              // UNUSUAL_NONE, or its Unusual effect
	char system[UNUSUAL_SYSTEM_LEN];
	float offset;
}

static TitleLook s_Look[MAXPLAYERS + 1];

/** The title that `target` wears over their own head, whatever they are disguised as. */
static void Disguise_Read(int target, TitleLook look)
{
	int count;
	float period, offset;
	Overhead_OwnText(target, look.text, sizeof(TitleLook::text));
	Overhead_OwnRgb(target, look.rgb);
	look.mode = Overhead_OwnGradient(target, look.stops, count, period);
	look.count = count;
	look.period = period;
	look.percent = OverheadSize_OwnPercent(target);
	look.kind = Unusual_OwnTitle(target, look.system, sizeof(TitleLook::system), offset);
	look.offset = offset;
}

static bool Disguise_SameEffect(const TitleLook a, const TitleLook b)
{
	return a.kind == b.kind && StrEqual(a.system, b.system);
}

/** Same words in the same colours. The size is read on each tick (OverheadSize_Follow). */
static bool Disguise_SameText(const TitleLook a, const TitleLook b)
{
	if (!StrEqual(a.text, b.text) || a.mode != b.mode || a.count != b.count || a.period != b.period)
	{
		return false;
	}
	for (int i = 0; i < 3; i++)
	{
		if (a.rgb[i] != b.rgb[i])
		{
			return false;
		}
	}
	for (int i = 0; i < a.count; i++)
	{
		if (a.stops[i] != b.stops[i])
		{
			return false;
		}
	}
	return true;
}

/** TitanDisguiseCopy: `spy` looks like `target`; also when the target changes their title. */
public void Disguise_Copy(int spy, int target, bool first)
{
	TitleLook look;
	Disguise_Read(target, look);
	bool effect = !Disguise_SameEffect(look, s_Look[spy]);
	bool text = !Disguise_SameText(look, s_Look[spy]);
	s_Look[spy] = look;
	if (first)
	{
		Overhead_Remove(spy); // their own: a timer can see the disguise before the condition hook does
	}
	if (effect)
	{
		Unusual_Remove(spy); // the next tick makes the new one
	}
	// Also when it is missing: that hook, one frame late, takes the copied title for their own and removes it.
	if (first || text || g_sOverheadText[spy][0] == '\0')
	{
		Overhead_Update(spy);
	}
	if (first)
	{
		Disguise_Log(spy, target);
	}
}

/** TitanDisguiseEnd: nothing of the copied title stays. */
public void Disguise_End(int spy)
{
	TitleLook none;
	s_Look[spy] = none;
	Overhead_Remove(spy);
}

/** The line that says what a disguise copied. */
static void Disguise_Log(int spy, int target)
{
	if (s_Look[spy].text[0] == '\0')
	{
		LogMessage("Disguise: %N copies %N, who wears no title", spy, target);
		return;
	}
	LogMessage("Disguise: %N copies the title of %N for the enemy team: \"%s\", colour %02X%02X%02X, %s, size %d%%, Unusual effect %s",
		spy, target, s_Look[spy].text, s_Look[spy].rgb[0], s_Look[spy].rgb[1], s_Look[spy].rgb[2],
		s_Look[spy].mode == TITAN_GRADIENT_NONE ? "no gradient" : "with its gradient", s_Look[spy].percent,
		s_Look[spy].kind == UNUSUAL_NONE ? "none" : s_Look[spy].system);
}

bool Disguise_HasTitle(int spy)
{
	return s_Look[spy].text[0] != '\0';
}

void Disguise_Text(int spy, char[] text, int maxlen)
{
	strcopy(text, maxlen, s_Look[spy].text);
}

void Disguise_Rgb(int spy, int rgb[3])
{
	rgb = s_Look[spy].rgb;
}

int Disguise_Gradient(int spy, int stops[TITAN_GRADIENT_STOPS_MAX], int &count, float &period)
{
	stops = s_Look[spy].stops;
	count = s_Look[spy].count;
	period = s_Look[spy].period;
	return s_Look[spy].mode;
}

int Disguise_Percent(int spy)
{
	return s_Look[spy].percent;
}

int Disguise_Effect(int spy, char[] system, int maxlen, float &offset)
{
	strcopy(system, maxlen, s_Look[spy].system);
	offset = s_Look[spy].offset;
	return s_Look[spy].kind;
}
