// titan-mvm: the pure parts of the versions a run was played with (#1845): the lists of weapon stats
// ("x1000:3 x1000-mvm:5", as tf2x1000 and tf2x10 show them) and the fingerprint of a mission file.
// Included by titan-mvm.sp and by tests/test-titan-mvm-versions.sp on its own. Needs <sourcemod>.

/** Room for one list: "x1000-mvm:12". */
#define VERSIONS_ENTRY 32

/** Whether `have` has this very entry. */
bool Versions_Has(const char[] have, const char[] entry)
{
	char parts[16][VERSIONS_ENTRY];
	int count = ExplodeString(have, " ", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < count; i++)
	{
		if (StrEqual(parts[i], entry))
		{
			return true;
		}
	}
	return false;
}

/** Splits "x1000-mvm:5". False when it is no such thing. */
bool Versions_Split(const char[] entry, char[] list, int maxlen, int &version)
{
	int colon = FindCharInString(entry, ':');
	if (colon < 1 || colon >= maxlen || StringToIntEx(entry[colon + 1], version) == 0 || version < 0)
	{
		return false;
	}
	strcopy(list, colon + 1 < maxlen ? colon + 1 : maxlen, entry);
	return true;
}

/** Adds the entries of `now` that `have` lacks. True when one of its lists was there in another version. */
bool Versions_Merge(char[] have, int maxlen, const char[] now)
{
	char parts[16][VERSIONS_ENTRY], olds[16][VERSIONS_ENTRY], list[VERSIONS_ENTRY], old[VERSIONS_ENTRY];
	int count = ExplodeString(now, " ", parts, sizeof(parts), sizeof(parts[]));
	int had = ExplodeString(have, " ", olds, sizeof(olds), sizeof(olds[]));
	int version;
	bool other;
	for (int i = 0; i < count; i++)
	{
		if (!Versions_Split(parts[i], list, sizeof(list), version) || Versions_Has(have, parts[i]))
		{
			continue;
		}
		for (int j = 0; j < had; j++)
		{
			if (Versions_Split(olds[j], old, sizeof(old), version) && StrEqual(old, list))
			{
				other = true;
			}
		}
		Format(have, maxlen, "%s%s%s", have, have[0] == '\0' ? "" : " ", parts[i]);
	}
	return other;
}

/** FNV-1a over some more bytes; start with VERSIONS_HASH. */
#define VERSIONS_HASH 0x811C9DC5

int Versions_Hash(int hash, const int[] bytes, int count)
{
	for (int i = 0; i < count; i++)
	{
		hash = (hash ^ (bytes[i] & 0xFF)) * 0x01000193;
	}
	return hash;
}
