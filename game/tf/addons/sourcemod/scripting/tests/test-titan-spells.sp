// Tests of the Halloween spell tables (include/titan/spells.inc, #1681): which
// item function is which spell, which spells take each other's place and which
// class a spell works on. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/spells>

public Plugin myinfo =
{
	name = "Titan tests: titan spells",
	author = "Titan",
	description = "SourceMod tests of include/titan/spells.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-spells");
	Tests_Run("TitanSpell_Index", Test_Index);
	Tests_Run("TitanSpell_SameKind", Test_SameKind);
	Tests_Run("TitanSpell_WorksOn", Test_WorksOn);
	Tests_Run("spell attributes and values", Test_Attributes);
	Tests_Run("TitanSpell_IsWeaponWearable", Test_WeaponWearable);
	Tests_End();
}

void Test_Index()
{
	char fn[48], name[48];
	for (int i = 0; i < TITAN_SPELL_COUNT; i++)
	{
		TitanSpell_Function(i, fn, sizeof(fn));
		TitanSpell_Name(i, name, sizeof(name));
		AssertEq(name, TitanSpell_Index(fn), i);
	}
	AssertEq("another item", TitanSpell_Index("Item_Saxxy"), -1);
	AssertEq("an unknown spell", TitanSpell_Index("Item_SpellUnknown"), -1);
	AssertEq("no item", TitanSpell_Index(""), -1);
}

void Test_SameKind()
{
	int purple = TitanSpell_Index("Item_SpellBruisedPurpleFootprints");
	int horseshoes = TitanSpell_Index("Item_SpellHeadlessHorseshoes");
	int dieJob = TitanSpell_Index("Item_SpellDieJob");
	int spectrum = TitanSpell_Index("Item_SpellSpectralSpectrum");
	int rockets = TitanSpell_Index("Item_SpellSquashRockets");
	int grenades = TitanSpell_Index("Item_SpellGourdGrenades");
	int scout = TitanSpell_Index("Item_SpellScoutsSpectralSnarl");
	int spy = TitanSpell_Index("Item_SpellSpysCreepyCroon");
	AssertTrue("two footprints", TitanSpell_SameKind(purple, horseshoes));
	AssertTrue("two paints", TitanSpell_SameKind(dieJob, spectrum));
	AssertFalse("footprints and paint", TitanSpell_SameKind(purple, dieJob));
	AssertFalse("the pumpkins of two classes", TitanSpell_SameKind(rockets, grenades));
	AssertFalse("the voices of two classes", TitanSpell_SameKind(scout, spy));
}

void Test_WorksOn()
{
	int grenades = TitanSpell_Index("Item_SpellGourdGrenades");
	int flame = TitanSpell_Index("Item_SpellSpectralFlame");
	int exorcism = TitanSpell_Index("Item_SpellExorcism");
	AssertTrue("Gourd Grenades on the Demoman", TitanSpell_WorksOn(grenades, TFClass_DemoMan));
	AssertFalse("Gourd Grenades on the Soldier", TitanSpell_WorksOn(grenades, TFClass_Soldier));
	AssertTrue("Spectral Flame on the Pyro", TitanSpell_WorksOn(flame, TFClass_Pyro));
	AssertFalse("Spectral Flame on the Spy", TitanSpell_WorksOn(flame, TFClass_Spy));
	AssertTrue("Exorcism on the Medic", TitanSpell_WorksOn(exorcism, TFClass_Medic));
}

void Test_Attributes()
{
	char name[64];
	int spell = TitanSpell_Index("Item_SpellTeamSpiritFootprints");
	TitanSpell_AttributeName(TitanSpell_Attribute(spell), name, sizeof(name));
	AssertStrEq("Team Spirit attribute", name, "SPELL: set Halloween footstep type");
	AssertTrue("Team Spirit value", TitanSpell_Value(spell) == 1.0);
	spell = TitanSpell_Index("Item_SpellSinisterStaining");
	TitanSpell_AttributeName(TitanSpell_Attribute(spell), name, sizeof(name));
	AssertStrEq("Sinister Staining attribute", name, "SPELL: set item tint RGB");
	AssertTrue("Sinister Staining value", TitanSpell_Value(spell) == 4.0);
	AssertTrue("Sinister Staining class", TitanSpell_Class(spell) == TFClass_Unknown);
}

void Test_WeaponWearable()
{
	AssertTrue("the Gunboats", TitanSpell_IsWeaponWearable(133));
	AssertTrue("the Cozy Camper", TitanSpell_IsWeaponWearable(642));
	AssertFalse("the Team Captain", TitanSpell_IsWeaponWearable(378));
}
