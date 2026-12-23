// titan-mvm: what an upgrade of the station was when it was bought (titantf/titan#1647). Used by
// autoupgrade-carry.sp, which marks TF2's entries with the number of a definition here.
//
// It reads and, for one call at a time, changes the station's list in TF2's memory (CMannVsMachineUpgradeManager,
// g_MannVsMachineUpgrades). Everything ends with the map.

#define CARRY_LIST "g_MannVsMachineUpgrades"

/* 32-bit places: the station's list in g_MannVsMachineUpgrades, and an upgrade in it (CMannVsMachineUpgrades). */
#define CARRY_AT_DATA 0x0C
#define CARRY_AT_COUNT 0x18
#define CARRY_SIZE 0x15C
#define CARRY_AT_REST 0x144
#define CARRY_NAME_INTS 16
/** The attribute's name, then increment, cap, cost, group, quality and tier: all but the icon. */
#define CARRY_INTS 22
/** What an upgrade was when it was bought. */
enum struct CarryDef
{
	int index;
	int data[CARRY_INTS];
}

static Address s_pCarryUpgrades;
static ArrayList s_hCarryDefs;   // CarryDef, by the number in the mark

void CarryDefs_Init(GameData conf)
{
	s_pCarryUpgrades = conf.GetMemSig(CARRY_LIST);
	s_hCarryDefs = new ArrayList(sizeof(CarryDef));
}

bool CarryDefs_Ready()
{
	return s_pCarryUpgrades != Address_Null;
}

void CarryDefs_Clear()
{
	s_hCarryDefs.Clear();
}

/** What the marked entry for upgrade `index` was. False for a mark that is not ours. */
bool CarryDefs_Of(int mark, int index, CarryDef def)
{
	int id = AutoCarry_MarkId(mark & 0xFFFF, s_hCarryDefs.Length);
	if (id != -1)
	{
		s_hCarryDefs.GetArray(id, def, sizeof(def));
	}
	return id != -1 && def.index == index;
}

/** The number of the definition this upgrade has in the station's list now, -1 when there is none. */
int CarryDefs_Note(int index)
{
	CarryDef now, known;
	if (index < 0 || index >= CarryDefs_Count())
	{
		return -1;
	}
	now.index = index;
	CarryDefs_Read(index, now.data);
	for (int i = 0; i < s_hCarryDefs.Length; i++)
	{
		if (s_hCarryDefs.Get(i, CarryDef::index) != index)
		{
			continue;
		}
		s_hCarryDefs.GetArray(i, known, sizeof(known));
		if (CarryDefs_Same(now.data, known.data))
		{
			return i;
		}
	}
	return s_hCarryDefs.Length > CARRY_MARK_MOST ? -1 : s_hCarryDefs.PushArray(now, sizeof(now));
}

/** How many upgrades the station's list has now. */
int CarryDefs_Count()
{
	int count = LoadFromAddress(s_pCarryUpgrades + view_as<Address>(CARRY_AT_COUNT), NumberType_Int32);
	return count > 0 && count <= 1024 && CarryDefs_At(0) != Address_Null ? count : 0;
}

Address CarryDefs_At(int index)
{
	Address first = LoadFromAddress(s_pCarryUpgrades + view_as<Address>(CARRY_AT_DATA), NumberType_Int32);
	return first == Address_Null ? Address_Null : first + view_as<Address>(index * CARRY_SIZE);
}

static Address CarryDefs_IntAt(Address upgrade, int i)
{
	return upgrade + view_as<Address>(i < CARRY_NAME_INTS ? i * 4 : CARRY_AT_REST + (i - CARRY_NAME_INTS) * 4);
}

void CarryDefs_Read(int index, int data[CARRY_INTS])
{
	Address upgrade = CarryDefs_At(index);
	for (int i = 0; i < CARRY_INTS; i++)
	{
		data[i] = LoadFromAddress(CarryDefs_IntAt(upgrade, i), NumberType_Int32);
	}
}

void CarryDefs_Write(int index, const int data[CARRY_INTS])
{
	Address upgrade = CarryDefs_At(index);
	for (int i = 0; i < CARRY_INTS; i++)
	{
		StoreToAddress(CarryDefs_IntAt(upgrade, i), data[i], NumberType_Int32, false);
	}
}

bool CarryDefs_Same(const int a[CARRY_INTS], const int b[CARRY_INTS])
{
	for (int i = 0; i < CARRY_INTS; i++)
	{
		if (a[i] != b[i])
		{
			return false;
		}
	}
	return true;
}
