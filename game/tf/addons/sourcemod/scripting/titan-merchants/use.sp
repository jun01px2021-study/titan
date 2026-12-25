// titan-merchants: using one. TF2 binds no key to +use, so the Medic call (E)
// works too: next to a merchant it opens his menu instead of the shout.

#define USE_WAIT_SECONDS 1.0

static int s_Buttons[MAXPLAYERS + 1];

void Use_Init()
{
	AddCommandListener(Listener_MedicCall, "voicemenu");
}

public void OnPlayerRunCmdPost(int client, int buttons)
{
	bool pressed = (buttons & IN_USE) != 0 && (s_Buttons[client] & IN_USE) == 0;
	s_Buttons[client] = buttons;
	if (pressed)
	{
		Use_Try(client);
	}
}

public Action Listener_MedicCall(int client, const char[] command, int args)
{
	char arg[8];
	GetCmdArgString(arg, sizeof(arg));
	return StrEqual(arg, "0 0") && Use_Try(client) ? Plugin_Stop : Plugin_Continue;
}

/** True when the player stands at a merchant and looks at him. */
static bool Use_Try(int client)
{
	if (!Merchants_IsPlayer(client))
	{
		return false;
	}
	float now = GetGameTime();
	for (int who = 0; who < MERCHANT_COUNT; who++)
	{
		if (!g_Merchant[who].out || g_Merchant[who].backAt != 0.0 || !Talk_LooksAt(client, who))
		{
			continue;
		}
		if (now - g_UsedAt[client] >= USE_WAIT_SECONDS || now < g_UsedAt[client])
		{
			g_UsedAt[client] = now;
			Use_Merchant(client, who, now);
		}
		return true;
	}
	return false;
}

static void Use_Merchant(int client, int who, float now)
{
	g_Met[client] |= 1 << who;
	Use_Open(client, who);

	bool turned = Merchants_Poke(g_Merchant[who].pokes, now - g_Merchant[who].pokedAt);
	g_Merchant[who].pokedAt = now;
	if (Drop_Roll(who, client))
	{
		Talk_Say(who, Say_SupplyDrop, client);
		return;
	}
	if (turned)
	{
		Spawn_Change(who);
		Talk_Say(who, g_Merchant[who].egg ? Say_Hidden : Say_HiddenUndo, client);
		return;
	}
	Talk_Say(who, g_Greeted[client] & (1 << who) ? Say_Click : Say_Greeting, client);
	g_Greeted[client] |= 1 << who;
}

/** His menu is a chat command of the plugin that owns it, named like his page on the website. */
static void Use_Open(int client, int who)
{
	char command[32];
	FormatEx(command, sizeof(command), "sm_%s", g_sMerchantPage[who]);
	bool here = CommandExists(command);
	LogMessage("[merchants] \"%L\" used %s: %s%s", client, g_sMerchantName[who], command, here ? "" : " is not on this server");
	if (here)
	{
		FakeClientCommandEx(client, "%s", command);
		return;
	}
	Titan_PrintToChat(client, "%s has no menu on this server. Go to %stitan.tf/%s", g_sMerchantName[who], TITAN_COLOR_GOLD, g_sMerchantPage[who]);
}
