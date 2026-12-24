// titan-hud: what the title over a head looks like: its text, colour, gradient
// (overhead.sp draws it, overhead-size.sp has its size). Each player has their
// own from the profile or the Event host role; a disguised Spy has the one of
// the player they copy (#1841, disguise.sp), so every reader below asks for
// that one first.

/** Cache the title's colour, gradient and size from the profile (Cache_Profile). */
void Overhead_LoadTitle(int client)
{
	int percent;
	if (!TitanAPI_GetInt(client, "profile.title.size", percent)) // none on a title of normal size, or from an older API
	{
		percent = TITAN_OVERHEAD_SIZE_NORMAL;
	}
	OverheadSize_SetPercent(client, percent);

	char spec[128];
	if (!TitanAPI_GetString(client, "profile.title.gradient", spec, sizeof(spec)))
	{
		spec[0] = '\0';
	}
	g_iOverheadGradMode[client] = Titan_ParseGradient(spec, g_iOverheadGradStops[client],
		g_iOverheadGradCount[client], g_flOverheadGradPeriod[client]);

	bool still;
	g_bOverheadStill[client] = TitanAPI_GetBool(client, "profile.title.still", still) && still;

	char hex[32];
	if (!TitanAPI_GetString(client, "profile.title.color", hex, sizeof(hex)))
	{
		hex[0] = '\0';
	}
	int rgb[3];
	Hud_TitleColor(hex, rgb);
	g_iOverheadRgb[client][0] = rgb[0];
	g_iOverheadRgb[client][1] = rgb[1];
	g_iOverheadRgb[client][2] = rgb[2];
}

/**
 * The gradient of `client`'s own title (#1343): the snapshot's, else the Titan+
 * set on the Titan+ title (an API from before #1343). Its mode
 * (TITAN_GRADIENT_*); none while the Event host role shows, or when the wearer
 * picked still colours for the title (#1678).
 */
int Overhead_OwnGradient(int client, int stops[TITAN_GRADIENT_STOPS_MAX], int &count, float &period)
{
	count = 0;
	period = TITAN_SHIMMER_PERIOD;
	if (EventHost_Is(client) || g_bOverheadStill[client])
	{
		return TITAN_GRADIENT_NONE;
	}
	int mode = g_iOverheadGradMode[client];
	if (mode != TITAN_GRADIENT_NONE)
	{
		count = g_iOverheadGradCount[client];
		period = g_flOverheadGradPeriod[client];
		for (int i = 0; i < count; i++)
		{
			stops[i] = g_iOverheadGradStops[client][i];
		}
		return mode;
	}
	if (StrEqual(g_Cache[client].ranks, OVERHEAD_PLUS_TITLE))
	{
		return Titan_PlusGradient(stops, count, period);
	}
	return TITAN_GRADIENT_NONE;
}

/** The text over `client`'s head when it is their own: the Event host role while it runs, else the worn title. */
void Overhead_OwnText(int client, char[] text, int maxlen)
{
	strcopy(text, maxlen, EventHost_Is(client) ? EVENT_HOST_TEXT : g_Cache[client].ranks);
}

/** The still colour of that text: the role's blue, or the title's colour. */
void Overhead_OwnRgb(int client, int rgb[3])
{
	if (EventHost_Is(client))
	{
		EventHost_Rgb(rgb);
		return;
	}
	rgb = g_iOverheadRgb[client];
}

/** The gradient of the title over `client`: the copied one of a disguised Spy, else their own. */
int Overhead_Gradient(int client, int stops[TITAN_GRADIENT_STOPS_MAX], int &count, float &period)
{
	return Titan_DisguiseOn(client) ? Disguise_Gradient(client, stops, count, period)
		: Overhead_OwnGradient(client, stops, count, period);
}

/** The kind of gradient of the title over `client` (TITAN_GRADIENT_*). */
int Overhead_Shimmer(int client)
{
	int stops[TITAN_GRADIENT_STOPS_MAX], count;
	float period;
	return Overhead_Gradient(client, stops, count, period);
}

/** The colour of that gradient now at `centre` (0 left .. 1 right) of the word. */
void Overhead_GradientColor(int client, float centre, int rgb[3])
{
	int stops[TITAN_GRADIENT_STOPS_MAX], count;
	float period;
	int mode = Overhead_Gradient(client, stops, count, period);
	Titan_GradientColor(mode, stops, count, period, GetGameTime(), centre, rgb);
}

/** The text over `client`'s head. */
void Overhead_Text(int client, char[] text, int maxlen)
{
	if (Titan_DisguiseOn(client))
	{
		Disguise_Text(client, text, maxlen);
		return;
	}
	Overhead_OwnText(client, text, maxlen);
}

/** The colour over `client`'s head: the shimmer now, or the still colour, at `alpha`. */
void Overhead_Color(int client, int alpha, int color[4])
{
	int rgb[3];
	if (Overhead_Shimmer(client) != TITAN_GRADIENT_NONE)
	{
		Overhead_GradientColor(client, 0.0, rgb);
	}
	else if (Titan_DisguiseOn(client))
	{
		Disguise_Rgb(client, rgb);
	}
	else
	{
		Overhead_OwnRgb(client, rgb);
	}
	color[0] = rgb[0];
	color[1] = rgb[1];
	color[2] = rgb[2];
	color[3] = alpha;
}
