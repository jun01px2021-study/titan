// The wave bar at the top of the screen (tf_objective_resource): what a wave still has to send. Part of mission-test.sp.

// One entry of the wave bar: icon name, robots left and flags. False after the last one.
bool WaveClass(int i, char[] icon, int len, int &count, int &flags)
{
	int e = Resource();
	if (e == -1 || i >= 24) return false;
	char two[2];
	if (i >= 12) two = "2";
	char p[64];
	Format(p, sizeof(p), "m_iszMannVsMachineWaveClassNames%s", two);
	if (!HasEntProp(e, Prop_Send, p)) return false;
	GetEntPropString(e, Prop_Send, p, icon, len, i % 12);
	Format(p, sizeof(p), "m_nMannVsMachineWaveClassCounts%s", two);
	count = GetEntProp(e, Prop_Send, p, _, i % 12);
	Format(p, sizeof(p), "m_nMannVsMachineWaveClassFlags%s", two);
	flags = GetEntProp(e, Prop_Send, p, _, i % 12);
	return true;
}

int Left()
{
	int sum, count, flags;
	char icon[64];
	for (int i = 0; WaveClass(i, icon, sizeof(icon), count, flags); i++) if (flags & CLASS_NORMAL && count > 0) sum += count;
	return sum;
}

// Support robots come back for as long as the wave runs; their deaths do not bring its end closer.
bool IsSupport(int c)
{
	char mine[64], icon[64];
	if (!HasEntProp(c, Prop_Send, "m_iszClassIcon")) return false;
	GetEntPropString(c, Prop_Send, "m_iszClassIcon", mine, sizeof(mine));
	int count, flags;
	bool listed;
	for (int i = 0; WaveClass(i, icon, sizeof(icon), count, flags); i++)
	{
		if (!icon[0] || !StrEqual(icon, mine, false)) continue;
		listed = true;
		if (flags & CLASS_NORMAL && count > 0) return false;
	}
	return listed;
}
