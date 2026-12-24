// titan-seasonal: the themes a Weather Machine offers (titantf/titan#330), next to
// the weather it has already (weather.sp). Natives for titan-consumables.
//
// One of these lasts until the map ends, like its weather. An admin comes first:
// it cannot start on a map with a theme or a weather that an admin chose or saved,
// nor in Christmas week or at New Year, and an admin's choice ends it. The themes
// with thick or near fog and the darkest one are not offered (Theme_ForItem).

/** The theme can start on this map now. */
static bool ThemeItem_Can(ThemeId theme)
{
	return Theme_ForItem(theme, Theme_MapIsNight()) && ThemeChoose_ItemFree() && Weather_ThemeFree(Theme_Has(theme, THEME_SNOWS));
}

static ThemeId ThemeItem_Param()
{
	char name[16];
	GetNativeString(1, name, sizeof(name));
	return Theme_ByName(name);
}

/** Native TitanSeasonal_ItemTheme(index, name, nameLen, title, titleLen). */
public any Native_ItemTheme(Handle plugin, int numParams)
{
	int left = GetNativeCell(1);
	for (int i = 1; i < view_as<int>(Theme_Count); i++)
	{
		if (Theme_ForItem(view_as<ThemeId>(i), false) && left-- == 0)
		{
			SetNativeString(2, g_sThemeNames[i], GetNativeCell(3));
			SetNativeString(4, g_sThemeTitles[i], GetNativeCell(5));
			return true;
		}
	}
	return false;
}

/** Native TitanSeasonal_CanStartTheme(name). */
public any Native_CanStartTheme(Handle plugin, int numParams)
{
	return ThemeItem_Can(ThemeItem_Param());
}

/** Native TitanSeasonal_StartTheme(name): false (the item is refunded) leaves the map as it was. */
public any Native_StartTheme(Handle plugin, int numParams)
{
	ThemeId theme = ThemeItem_Param();
	return ThemeItem_Can(theme) && ThemeChoose_SetItem(theme);
}

/** Native TitanSeasonal_NewYearTheme(): why the item cannot be used now. */
public any Native_NewYearTheme(Handle plugin, int numParams)
{
	return ThemeDate_Now() == ThemeDate_NewYear;
}

/** Native TitanSeasonal_ChristmasWeek(): the other reason. */
public any Native_ChristmasWeek(Handle plugin, int numParams)
{
	return ThemeDate_Now() == ThemeDate_Christmas;
}
