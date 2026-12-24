// titan-mvm: the pure parts of the mission reader (#1483): what a group of robots (a WaveSpawn of
// the mission file) holds, when the last one of it can be out, and the sums of a wave. Included by
// titan-mvm.sp and by tests/test-titan-mvm-load.sp on its own. Needs <sourcemod>.

// Above these a wave is not one of robots to shoot but of a script: nothing says how long it takes.
#define LOAD_SECONDS_MAX 3600
#define LOAD_UNITS_MAX 2500.0
#define LOAD_HEALTH_READ 8000000.0 // an hour of shooting for six
#define LOAD_HEALTH_MAX 2000000000.0
#define LOAD_ROBOT_HEALTH 200      // a robot without health and class
#define LOAD_TANK_HEALTH 20000.0

/** What spawns together: robots, giants and tanks with their health, "RandomChoice" as its average. */
enum struct LoadUnits
{
	float robots;
	float health;
	float giants;
	float giantHealth;
	float tanks;
	float tankHealth;

	void Add(LoadUnits other, float times)
	{
		this.robots += other.robots * times;
		this.health += other.health * times;
		this.giants += other.giants * times;
		this.giantHealth += other.giantHealth * times;
		this.tanks += other.tanks * times;
		this.tankHealth += other.tankHealth * times;
	}

	float Count()
	{
		return this.robots + this.giants + this.tanks;
	}

	void Clear()
	{
		this.robots = 0.0;
		this.health = 0.0;
		this.giants = 0.0;
		this.giantHealth = 0.0;
		this.tanks = 0.0;
		this.tankHealth = 0.0;
	}
}

/** One WaveSpawn. The names are in lower case. */
enum struct LoadSpawn
{
	char name[64];
	char afterDead[64];     // WaitForAllDead
	char afterSpawned[64];  // WaitForAllSpawned
	int total;              // TotalCount
	int together;           // SpawnCount
	float before;           // WaitBeforeStarting
	float between;          // WaitBetweenSpawns
	bool support;           // comes until the wave ends: never counted
	LoadUnits units;        // one of each that spawns together
}

/** The health of a robot that has none of its own, by its class ("Heavyweapons"). */
int Load_ClassHealth(const char[] class)
{
	static const char names[][] = { "scout", "pyro", "demoman", "heavy", "engineer", "medic", "sniper", "spy" };
	static const int health[] = { 125, 175, 175, 300, 125, 150, 125, 125 };
	for (int i = 0; i < sizeof(names); i++)
	{
		if (strncmp(class, names[i], strlen(names[i]), false) == 0)
		{
			return health[i];
		}
	}
	return LOAD_ROBOT_HEALTH;
}

/** Seconds from the start of a group to its last robot. */
float Load_SpawnSeconds(int total, int together, float before, float between)
{
	int groups = together > 1 ? (total + together - 1) / together : total;
	return before + (groups > 1 ? float(groups - 1) * between : 0.0);
}

/** Seconds until the last robot of a wave can be out when each one dies at once, -1 when groups wait for each other. */
int Load_WaveSeconds(ArrayList spawns)
{
	int count = spawns.Length;
	float[] end = new float[count + 1];
	LoadSpawn spawn, other;
	bool moved = true;
	// Groups wait for others, also for later ones in the file: go over them until nothing moves.
	for (int pass = 0; moved && pass <= count; pass++)
	{
		moved = false;
		for (int i = 0; i < count; i++)
		{
			spawns.GetArray(i, spawn);
			float start = 0.0;
			for (int j = 0; j < count; j++)
			{
				if (j == i || end[j] <= start || (spawn.afterDead[0] == '\0' && spawn.afterSpawned[0] == '\0'))
				{
					continue;
				}
				spawns.GetArray(j, other);
				if (other.name[0] != '\0' && (StrEqual(other.name, spawn.afterDead) || StrEqual(other.name, spawn.afterSpawned)))
				{
					start = end[j];
				}
			}
			float done = start + Load_SpawnSeconds(spawn.total, spawn.together, spawn.before, spawn.between);
			if (done != end[i])
			{
				end[i] = done;
				moved = true;
			}
		}
	}
	if (moved)
	{
		return -1;
	}
	float last = 0.0;
	for (int i = 0; i < count; i++)
	{
		spawns.GetArray(i, spawn);
		if (!spawn.support && end[i] > last)
		{
			last = end[i];
		}
	}
	return RoundToCeil(last);
}

/** Everything of a wave that has to die, without support robots. */
void Load_WaveUnits(ArrayList spawns, LoadUnits sum)
{
	LoadSpawn spawn;
	for (int i = 0; i < spawns.Length; i++)
	{
		spawns.GetArray(i, spawn);
		float each = spawn.units.Count();
		if (!spawn.support && spawn.total > 0 && each > 0.0)
		{
			// TotalCount is all robots of the group, whatever share of them is a giant.
			sum.Add(spawn.units, float(spawn.total) / each);
		}
	}
}

/** The mission file says how long a wave takes: it has robots, not an endless number, and all of them come. */
bool Load_Readable(LoadUnits sum, int seconds)
{
	float count = sum.Count();
	return seconds >= 0 && seconds <= LOAD_SECONDS_MAX && count > 0.0 && count <= LOAD_UNITS_MAX
		&& sum.health + sum.giantHealth + sum.tankHealth <= LOAD_HEALTH_READ;
}

/** The same. A wave it is not said of is sent as all zeros: the website gives only that wave no star times. */
bool Load_Known(LoadUnits sum, int &seconds)
{
	if (Load_Readable(sum, seconds))
	{
		return true;
	}
	sum.Clear();
	seconds = 0;
	return false;
}

/** A sum as a whole number that fits a cell. */
int Load_Whole(float value)
{
	return value >= LOAD_HEALTH_MAX ? RoundToFloor(LOAD_HEALTH_MAX) : RoundToNearest(value);
}
