// titan-hop: the rules of Auto seed that need no game (#1691), tested in tests/test-titan-hop.sp.

/** Seconds between two questions to the website. The boost ends after 10 minutes without one. */
#define SEED_ASK_LEAST 60
#define SEED_ASK_MOST 300

/** Seconds until the next question, from the website's answer. */
int AutoSeed_AskIn(int seconds)
{
	if (seconds < SEED_ASK_LEAST)
	{
		return SEED_ASK_LEAST;
	}
	return seconds > SEED_ASK_MOST ? SEED_ASK_MOST : seconds;
}

/**
 * A wave or a round is being played, so nobody is moved. In MvM only a running wave
 * counts. Else also sudden death, but not setup time or "waiting for players".
 */
bool AutoSeed_IsRunning(bool mvm, bool running, bool stalemate, bool waiting, bool setup)
{
	if (mvm)
	{
		return running;
	}
	return (running || stalemate) && !waiting && !setup;
}

/** "on" or "1", "off" or "0" after `!autoseed`; false for another word. */
bool AutoSeed_ParseWord(const char[] word, bool &on)
{
	on = StrEqual(word, "on", false) || StrEqual(word, "1");
	return on || StrEqual(word, "off", false) || StrEqual(word, "0");
}

/** The next code of a ";HK;SEA;" list; false at its end. Start with `pos` 0. */
bool AutoSeed_NextRegion(const char[] list, int &pos, char[] code, int maxlen)
{
	while (list[pos] == ';')
	{
		pos++;
	}
	int len = 0;
	while (list[pos] != '\0' && list[pos] != ';')
	{
		if (len < maxlen - 1)
		{
			code[len++] = list[pos];
		}
		pos++;
	}
	code[len] = '\0';
	return len > 0;
}
