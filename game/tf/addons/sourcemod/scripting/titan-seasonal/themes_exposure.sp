// titan-seasonal: the exposure under a dark theme (titantf/titan#1857), included before
// themes.sp. With HDR on, the game makes a dark picture brighter by itself, up to twice,
// like an eye that gets used to the dark: a night theme looked like the day it was made
// from. The map's env_tonemap_controller has the limits of that, so while a dark step of
// the light is on, ours are there instead. A map without one gets one from us. The map
// has its own back when the theme ends. A game with HDR off has no exposure at all.
//
// Maps set their limits themselves when a round starts and at the doors of a house, so
// they are looked at every two seconds: what the map has set since is what it gets back.

#define THEME_TONES       8
#define THEME_TONE_LOOK   2.0
#define THEME_TONE_MIN    0.5  // the game's own limits (mat_autoexposure_min and _max)
#define THEME_TONE_MAX    2.0

enum struct ThemeTone
{
	int ref;          // 0 = a free slot
	bool made;        // by us
	bool useMin;      // the map's own
	bool useMax;
	float min;
	float max;
	float setMin;     // ours
	float setMax;
}

static ThemeTone s_Tones[THEME_TONES];
static int s_iToneCount;        // held at the last look
static bool s_bToneOurs;        // ... and that one is ours
static float s_flToneLimit;     // 0.0 = as the map wants
static Handle s_hToneLook;

/** Before the theme of the map is set. */
void ThemeExposure_OnMapStart()
{
	for (int i = 0; i < THEME_TONES; i++)
	{
		s_Tones[i].ref = 0;
	}
	s_flToneLimit = 0.0;
	s_hToneLook = null; // the map change stopped it
}

/** A new round has made the map's entities again and taken ours away. */
void ThemeExposure_OnRoundStart()
{
	if (s_flToneLimit > 0.0)
	{
		Tone_HoldAll();
	}
}

/** No more exposure than this on the whole map, 0.0 to give it back. */
void ThemeExposure_Set(float limit)
{
	if (limit == s_flToneLimit)
	{
		return;
	}
	bool first = s_flToneLimit <= 0.0;
	s_flToneLimit = limit;
	if (limit <= 0.0)
	{
		delete s_hToneLook;
		Tone_BackAll();
		return;
	}
	Tone_HoldAll();
	if (first)
	{
		s_hToneLook = CreateTimer(THEME_TONE_LOOK, Timer_ThemeTone, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
		LogMessage("Theme: the exposure of this map has a limit now, on %d tone controllers%s", s_iToneCount, s_bToneOurs ? " (ours, the map has none)" : "");
	}
}

public Action Timer_ThemeTone(Handle timer)
{
	Tone_HoldAll();
	return Plugin_Continue;
}

/** Every tone controller of the map keeps to the limit; without one there is one of ours. */
static void Tone_HoldAll()
{
	int entity = -1;
	s_iToneCount = 0;
	while ((entity = FindEntityByClassname(entity, "env_tonemap_controller")) != -1)
	{
		Tone_Hold(entity, false);
	}
	if (s_iToneCount == 0 && Titan_CanSpawnEntity())
	{
		entity = CreateEntityByName("env_tonemap_controller");
		if (entity > MaxClients && DispatchSpawn(entity))
		{
			Tone_Hold(entity, true);
		}
		else if (entity > MaxClients)
		{
			RemoveEntity(entity);
		}
	}
}

static void Tone_Hold(int entity, bool made)
{
	if (!HasEntProp(entity, Prop_Send, "m_flCustomAutoExposureMax"))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	int at = -1;
	for (int i = 0; i < THEME_TONES; i++)
	{
		if (s_Tones[i].ref == ref)
		{
			at = i;
			break;
		}
		if (at == -1 && Tone_Entity(i) == -1)
		{
			at = i; // free, or its entity went with the last round
		}
	}
	if (at == -1)
	{
		return;
	}
	bool known = s_Tones[at].ref == ref;
	if (!known)
	{
		s_Tones[at].ref = ref;
		s_Tones[at].made = made;
	}
	s_iToneCount++;
	s_bToneOurs = s_Tones[at].made;
	bool useMin = GetEntProp(entity, Prop_Send, "m_bUseCustomAutoExposureMin") != 0;
	bool useMax = GetEntProp(entity, Prop_Send, "m_bUseCustomAutoExposureMax") != 0;
	float min = GetEntPropFloat(entity, Prop_Send, "m_flCustomAutoExposureMin");
	float max = GetEntPropFloat(entity, Prop_Send, "m_flCustomAutoExposureMax");
	bool setMin = !known || !useMin || min != s_Tones[at].setMin; // not ours: the map has just set it
	bool setMax = !known || !useMax || max != s_Tones[at].setMax;
	if (setMin)
	{
		s_Tones[at].useMin = useMin;
		s_Tones[at].min = min;
	}
	if (setMax)
	{
		s_Tones[at].useMax = useMax;
		s_Tones[at].max = max;
	}
	float most = Theme_ExposureUnder(s_Tones[at].useMax ? s_Tones[at].max : 0.0, THEME_TONE_MAX, s_flToneLimit);
	float least = Theme_ExposureUnder(s_Tones[at].useMin ? s_Tones[at].min : 0.0, THEME_TONE_MIN, most);
	if (setMin || least != s_Tones[at].setMin)
	{
		s_Tones[at].setMin = least;
		Tone_Put(entity, "Min", true, least);
	}
	if (setMax || most != s_Tones[at].setMax)
	{
		s_Tones[at].setMax = most;
		Tone_Put(entity, "Max", true, most);
	}
}

static void Tone_BackAll()
{
	for (int i = 0; i < THEME_TONES; i++)
	{
		int entity = Tone_Entity(i);
		s_Tones[i].ref = 0;
		if (entity == -1)
		{
			continue;
		}
		if (s_Tones[i].made)
		{
			RemoveEntity(entity);
			continue;
		}
		Tone_Put(entity, "Min", s_Tones[i].useMin, s_Tones[i].min);
		Tone_Put(entity, "Max", s_Tones[i].useMax, s_Tones[i].max);
	}
}

/** The entity of a slot, -1 when it has none. */
static int Tone_Entity(int at)
{
	return s_Tones[at].ref == 0 ? -1 : EntRefToEntIndex(s_Tones[at].ref);
}

/** `end` is "Min" or "Max". */
static void Tone_Put(int entity, const char[] end, bool use, float value)
{
	char prop[40];
	Format(prop, sizeof(prop), "m_flCustomAutoExposure%s", end);
	SetEntPropFloat(entity, Prop_Send, prop, value);
	Format(prop, sizeof(prop), "m_bUseCustomAutoExposure%s", end);
	SetEntProp(entity, Prop_Send, prop, use);
}
