// Tests of the falling leaves and the rain (titan-seasonal/weather_fall_pure.sp,
// titantf/titan#1857): how much falls, how close it comes and the two material
// files. Part of test-titan-seasonal.sp, which includes it.

void Fall_RunTests()
{
	Tests_Run("Rain and leaves: limits", Test_FallLimits);
	Tests_Run("Rain and leaves: light, normal and heavy", Test_FallAmounts);
	Tests_Run("Rain and leaves: material files", Test_FallMaterials);
	Tests_Run("Rain and leaves: who fetches them", Test_FallFetches);
}

void Test_FallLimits()
{
	int count = view_as<int>(Fall_Count);
	AssertTrue("a line for each in every table", sizeof(g_sFallNames) == count && sizeof(g_sFallMaterial) == count
		&& sizeof(g_sFallPicture) == count && sizeof(g_sFallTile) == count && sizeof(g_sFallColor) == count
		&& sizeof(g_iFallAlpha) == count && sizeof(g_iFallRate) == count && sizeof(g_iFallSpeed) == count
		&& sizeof(g_iFallLength) == count && sizeof(g_flFallSpread) == count && sizeof(g_flFallDrift) == count
		&& sizeof(g_iFallWind) == count && sizeof(g_flFallSize) == count && sizeof(g_iFallRoll) == count
		&& sizeof(g_flFallUp) == count && sizeof(g_bFallGlows) == count);
	for (int i = 1; i < count; i++)
	{
		FallKind kind = view_as<FallKind>(i);
		AssertTrue(g_sFallNames[i], Fall_Most(kind) > 0 && Fall_Most(kind) <= FALL_MOST);
		AssertTrue("nothing close to the eyes", Fall_Nearest(kind) >= FALL_CLEAR);
		AssertTrue("they start over the head and end under the feet", g_flFallUp[i] > 0.0 && float(g_iFallLength[i]) > g_flFallUp[i] + 70.0);
	}
}

void Test_FallAmounts()
{
	AssertEq("off", Fall_Rate(Fall_Rain, 0), 0);
	AssertEq("normal is the table's", Fall_Rate(Fall_Rain, 2), g_iFallRate[Fall_Rain]);
	AssertEq("light is half of it", Fall_Rate(Fall_Rain, 1), g_iFallRate[Fall_Rain] / 2);
	AssertEq("heavy leaves are twice as many", Fall_Rate(Fall_Leaves, 3), g_iFallRate[Fall_Leaves] * 2);
	AssertTrue("light is never nothing", Fall_Rate(Fall_Mist, 1) > 0);
	int amounts[Fall_Count], rates[Fall_Count];
	amounts[Fall_Leaves] = 2;
	Fall_Rates(amounts, rates, FALL_WITH_SNOW);
	AssertEq("one kind alone is not cut", rates[Fall_Leaves], g_iFallRate[Fall_Leaves]);
	AssertEq("and the others stay off", rates[Fall_Rain], 0);
	for (int i = 1; i < view_as<int>(Fall_Count); i++)
	{
		amounts[i] = 3;
	}
	static const int limits[] = { FALL_ALL, FALL_WITH_SNOW };
	for (int at = 0; at < sizeof(limits); at++)
	{
		Fall_Rates(amounts, rates, limits[at]);
		int all = 0;
		for (int i = 1; i < view_as<int>(Fall_Count); i++)
		{
			AssertTrue("each still falls", rates[i] > 0);
			all += SnowFlake_Most(rates[i], g_iFallSpeed[i], g_iFallLength[i]);
		}
		AssertTrue("everything at its heaviest stays under the limit", all <= limits[at]);
	}
}

void Test_FallMaterials()
{
	char text[384];
	Fall_MaterialText(Fall_Leaves, text, sizeof(text));
	AssertStrEq("leaves", text, "\"UnlitGeneric\"\n{\n\t\"$basetexture\" \"effects/workshop/mapleleaf01\"\n\t\"$translucent\" \"1\"\n\t\"$vertexcolor\" \"1\"\n\t\"$vertexalpha\" \"1\"\n}\n");
	Fall_MaterialText(Fall_Rain, text, sizeof(text));
	AssertTrue("rain does not glow", StrContains(text, "$additive") == -1);
	AssertTrue("rain has its streaks", StrContains(text, "scale 4 1") != -1);
	AssertTrue("and is not cut off", StrContains(text, "}\n") != -1);
	Fall_MaterialText(Fall_Fireflies, text, sizeof(text));
	AssertStrEq("fireflies glow", text, "\"UnlitGeneric\"\n{\n\t\"$basetexture\" \"particle/particle_glow_05\"\n\t\"$additive\" \"1\"\n\t\"$vertexcolor\" \"1\"\n\t\"$vertexalpha\" \"1\"\n}\n");
	char dust[384];
	Fall_MaterialText(Fall_Mist, text, sizeof(text));
	Fall_MaterialText(Fall_Dust, dust, sizeof(dust));
	AssertStrEq("mist and dust share one file", text, dust);
}

void Test_FallFetches()
{
	AssertTrue("downloads on", Fall_Fetches("cl_allowdownload", "1"));
	AssertFalse("downloads off", Fall_Fetches("cl_allowdownload", "0"));
	AssertTrue("everything", Fall_Fetches("cl_downloadfilter", "all"));
	AssertTrue("all but sounds", Fall_Fetches("cl_downloadfilter", "nosounds"));
	AssertFalse("only maps", Fall_Fetches("cl_downloadfilter", "mapsonly"));
	AssertFalse("nothing", Fall_Fetches("cl_downloadfilter", "none"));
}
