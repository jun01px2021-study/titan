// Keeps "Golden Wrench" off the screen of a player who has none (titantf/titan#1594).
//
// The gold covers of the Golden skin are made as TF2's Golden Wrench. On the MvM servers Rafmod
// prints the names of worn items in the key hint on the right side (its InspectAttributes: after an
// upgrade is bought, in the upgrade station, on the inspect key). It passes over a worn item of the
// level our covers have (skin-copy.inc), but never over a weapon, and a new bow is a wrench for a
// moment (skin_bow.sp). So the text itself is looked at too, just before the player gets it: the name
// goes, everything else in the text stays. The log says which items carried the name.
//
// A player who holds the real Golden Wrench, or looks at a teammate who does, keeps the name.
#if defined _titan_skin_hint_included
 #endinput
#endif
#define _titan_skin_hint_included

#include <sdktools>
#include <titan/skin-copy>

/** A user message holds 255 bytes. */
#define SKIN_HINT_LEN 256
/** One log line per player in this many seconds. */
#define SKIN_HINT_LOG 600.0

/** The item's name in every language TF2 has (tf_*.txt, TF_Unique_Golden_Wrench). */
static const char s_sWrenchNames[][] =
{
	"Golden Wrench", "The Golden Wrench", "A Chave Inglesa Dourada", "Златният гаечен ключ", "Den Gyldne Skruenøgle",
	"De Gouden Moersleutel", "Kultainen jakoavain", "La Clé Dorée", "Der goldene Schraubenschlüssel",
	"Az Arany franciakulcs", "La Chiave inglese Dorata", "ゴールデンレンチ", "황금 렌치", "Llave Inglesa Dorada",
	"Gyllen skiftenøkkel", "Th' Wrench o' Gold", "Złoty klucz", "Золотой гаечный ключ", "黄金扳手",
	"La Llave Inglesa Dorada", "Den gyllene skiftnyckeln", "黃金扳手", "Altın İngiliz Anahtarı", "Золотий ключ"
};

static char s_sHint[MAXPLAYERS + 1][SKIN_HINT_LEN];
static float s_fHintLog[MAXPLAYERS + 1];
#if defined TITAN_LIVETEST
int g_iSkinHintHeld; // texts held back; SourceMod still shows those to a plain hook
#endif

/** Once, from OnPluginStart. */
stock void TitanSkinHint_Init()
{
	UserMsg id = GetUserMessageId("KeyHintText");
	if (id == INVALID_MESSAGE_ID)
	{
		LogError("Golden skin: no KeyHintText message, item names are not looked at");
		return;
	}
	HookUserMessage(id, TitanSkinHint_OnText, true);
}

/** The weapon is a bow that is the Golden Wrench for a moment (skin_bow.sp). */
stock bool TitanSkinHint_IsBow(int weapon)
{
	char classname[32];
	return GetEntityClassname(weapon, classname, sizeof(classname)) && StrEqual(classname, "tf_weapon_compound_bow")
		&& GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex") == TITAN_SKIN_COPY_ITEM;
}

public Action TitanSkinHint_OnText(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	int client = count == 1 ? players[0] : 0;
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return Plugin_Continue;
	}
#if !defined TITAN_LIVETEST // the names test reads what its bots get
	if (IsFakeClient(client))
	{
		return Plugin_Continue;
	}
#endif
	char text[SKIN_HINT_LEN];
	msg.ReadByte();
	msg.ReadString(text, sizeof(text));
	int names = TitanSkinHint_Strip(text, sizeof(text));
	if (names == 0 || TitanSkinHint_HasReal(client))
	{
		return Plugin_Continue;
	}
#if defined TITAN_LIVETEST
	g_iSkinHintHeld++;
#endif
	TitanSkinHint_Log(client, names);
	strcopy(s_sHint[client], sizeof(s_sHint[]), text);
	TrimString(text);
	if (text[0] != '\0')
	{
		// No message can be sent from inside a message hook.
		RequestFrame(TitanSkinHint_Send, GetClientUserId(client));
	}
	return Plugin_Handled;
}

public void TitanSkinHint_Send(any user)
{
	int client = GetClientOfUserId(user);
	if (client < 1 || !IsClientInGame(client))
	{
		return;
	}
	Handle msg = StartMessageOne("KeyHintText", client);
	BfWriteByte(msg, 1);
	BfWriteString(msg, s_sHint[client]);
	EndMessage();
}

/** Takes the name out, with the empty line under it; how many there were. Rafmod writes a name as "\nName\n\n". */
static int TitanSkinHint_Strip(char[] text, int size)
{
	int found = 0;
	char block[96];
	for (int i = 0; i < sizeof(s_sWrenchNames) && StrContains(text, "\n\n") != -1; i++)
	{
		Format(block, sizeof(block), "\n%s\n\n", s_sWrenchNames[i]);
		found += ReplaceString(text, size, block, "");
	}
	return found;
}

/** The player, or the teammate they look at, holds the real one. */
static bool TitanSkinHint_HasReal(int client)
{
	if (TitanSkinHint_Holds(client))
	{
		return true;
	}
	int target = IsPlayerAlive(client) ? GetClientAimTarget(client, true) : -1;
	return target > 0 && GetClientTeam(target) == GetClientTeam(client) && TitanSkinHint_Holds(target);
}

static bool TitanSkinHint_Holds(int client)
{
	for (int slot = 0; slot <= 5; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon != -1 && GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex") == TITAN_SKIN_COPY_ITEM && !TitanSkinHint_IsBow(weapon))
		{
			return true;
		}
	}
	return false;
}

/** What the player has on that could have carried the name: each cover with its item and level, and a bow that is a wrench. */
static void TitanSkinHint_Log(int client, int names)
{
	float now = GetEngineTime();
	if (s_fHintLog[client] != 0.0 && now - s_fHintLog[client] < SKIN_HINT_LOG)
	{
		return;
	}
	s_fHintLog[client] = now;
	char list[512], classname[32], netClass[64];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") != client || !TitanSkinCopy_Is(entity))
		{
			continue;
		}
		GetEntityClassname(entity, classname, sizeof(classname));
		int offset = GetEntityNetClass(entity, netClass, sizeof(netClass)) ? FindSendPropInfo(netClass, "m_iEntityLevel") : -1;
		Format(list, sizeof(list), "%s %s item %d level %d;", list, classname, GetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex"),
			offset > 0 ? GetEntData(entity, offset, 4) : -1);
	}
	int bow = GetPlayerWeaponSlot(client, 0);
	LogMessage("Golden skin: kept the name of the Golden Wrench off a player's screen, %d times in one text (class %d, bow is a wrench: %s, covers:%s)",
		names, GetEntProp(client, Prop_Send, "m_iClass"), bow != -1 && TitanSkinHint_IsBow(bow) ? "yes" : "no", list[0] == '\0' ? " none" : list);
}
