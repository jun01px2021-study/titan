// Tests of the contract summary at round end (titan-challenges/summary-pure.sp), #347.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/number>

#include "harness.sp"
#include "../titan-challenges/summary-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: round summary",
	author = "Titan",
	description = "SourceMod tests of the contract summary at round end",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-round-summary");
	Tests_Run("Summary_Merge", Test_Merge);
	Tests_Run("Summary_Sort", Test_Sort);
	Tests_Run("Summary_Shown", Test_Shown);
	Tests_Run("Summary_Line", Test_Line);
	Tests_End();
}

static void Entry(SummaryEntry entry, const char[] id, int gained, int current, int goal)
{
	strcopy(entry.id, sizeof(entry.id), id);
	strcopy(entry.label, sizeof(entry.label), "Daily Contract");
	strcopy(entry.name, sizeof(entry.name), "Get kills");
	entry.gained = gained;
	entry.current = current;
	entry.goal = goal;
}

void Test_Merge()
{
	ArrayList totals = new ArrayList(sizeof(SummaryEntry));
	SummaryEntry entry;
	Entry(entry, "a", 2, 5, 10);
	Summary_Merge(totals, entry);
	Entry(entry, "a", 3, 8, 10);
	Summary_Merge(totals, entry);
	Entry(entry, "b", 1, 1, 10);
	Summary_Merge(totals, entry);
	AssertEq("one entry per goal", totals.Length, 2);
	SummaryEntry got;
	totals.GetArray(0, got);
	AssertEq("the sum of the round", got.gained, 5);
	AssertEq("the newest progress", got.current, 8);
	delete totals;
}

void Test_Sort()
{
	ArrayList totals = new ArrayList(sizeof(SummaryEntry));
	SummaryEntry entry;
	Entry(entry, "damage", 500, 500, 100000);
	Summary_Merge(totals, entry);
	Entry(entry, "none", 5, 5, 0);
	Summary_Merge(totals, entry);
	Entry(entry, "kills", 3, 3, 10);
	Summary_Merge(totals, entry);
	Summary_Sort(totals);
	SummaryEntry got;
	totals.GetArray(0, got);
	AssertStrEq("the largest share of a goal first", got.id, "kills");
	totals.GetArray(1, got);
	AssertStrEq("then the smaller one", got.id, "damage");
	totals.GetArray(2, got);
	AssertStrEq("no goal last", got.id, "none");
	delete totals;
}

void Test_Shown()
{
	AssertEq("nothing moved", Summary_Shown(0), 0);
	AssertEq("four fit", Summary_Shown(4), 4);
	AssertEq("five: three and a line for the rest", Summary_Shown(5), 3);
}

void Test_Line()
{
	char line[192];
	SummaryEntry entry;
	Entry(entry, "a", 1200, 2400, 5000);
	Summary_Line(entry, line, sizeof(line));
	AssertStrEq("running", line, "Daily Contract 'Get kills' +1,200 (2,400/5,000)");
	Entry(entry, "a", 2, 10, 10);
	Summary_Line(entry, line, sizeof(line));
	AssertStrEq("complete", line, "Daily Contract 'Get kills' +2, complete");
}
