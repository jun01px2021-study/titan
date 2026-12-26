// One copy of the map list for a whole pass over it (titantf/titan#2504).
//
// Every map that is checked or weighed goes through a forward, and the forward gets a copy of the whole map list, so a
// listener cannot change the real one. Upstream makes that copy again for each map: 1,400 maps are 2,000 copies of
// 1,400 maps for one vote, and the server stands still for one to two seconds. A pass makes it once.
#if defined _umc_pass_included
	#endinput
#endif
#define _umc_pass_included

static Handle g_PassList = INVALID_HANDLE; // the map list of the open pass
static Handle g_PassCopy = INVALID_HANDLE;
static int g_PassTick;

static Handle UMC_CopyList(Handle list)
{
	Handle copy = CreateKeyValues("umc_rotation");
	KvCopySubkeys(list, copy);
	return copy;
}

/**
 * Starts a pass over `list`, which must stand at its root. False inside another pass: give the answer to UMC_PassClose.
 * A pass never lasts longer than its frame: one that an error left open is thrown away.
 */
stock bool UMC_PassOpen(Handle list)
{
	int tick = GetGameTickCount();
	if (g_PassCopy != INVALID_HANDLE)
	{
		if (g_PassTick == tick)
		{
			return false;
		}
		CloseHandle(g_PassCopy);
	}
	g_PassList = list;
	g_PassCopy = UMC_CopyList(list);
	g_PassTick = tick;
	return true;
}

stock void UMC_PassClose(bool opened)
{
	if (!opened || g_PassCopy == INVALID_HANDLE)
	{
		return;
	}
	CloseHandle(g_PassCopy);
	g_PassCopy = INVALID_HANDLE;
	g_PassList = INVALID_HANDLE;
}

/** A copy of `list` at its root: the one of the open pass, or a new one that the caller closes (`own`). */
stock Handle UMC_PassTake(Handle list, bool &own)
{
	own = g_PassCopy == INVALID_HANDLE || g_PassList != list || g_PassTick != GetGameTickCount();
	if (own)
	{
		return UMC_CopyList(list);
	}
	KvRewind(g_PassCopy);
	return g_PassCopy;
}
