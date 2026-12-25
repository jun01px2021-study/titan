// Modes that staff start by hand (titan-infection, titan-tanks, titan-spyops) never run on top of each other: each one
// answers `TitanEventMode_OnAsk` while it runs, and asks the others before it starts. Nothing is stored, so a plugin that
// stops or unloads leaves nothing behind.
//
// Every such plugin has this function, and calls TitanEventMode_OtherRuns before it starts, while it is off itself:
//   public Action TitanEventMode_OnAsk(char[] command, int maxlen)
//   {
//       if (!running) return Plugin_Continue;
//       strcopy(command, maxlen, "sm_mine");
//       return Plugin_Stop;
//   }
#if defined _titan_eventmode_included
 #endinput
#endif
#define _titan_eventmode_included

/** Does another mode that staff started run here? `command` gets its staff command. */
stock bool TitanEventMode_OtherRuns(char[] command, int maxlen)
{
	static GlobalForward ask;
	if (ask == null)
	{
		ask = new GlobalForward("TitanEventMode_OnAsk", ET_Hook, Param_String, Param_Cell);
	}
	command[0] = '\0';
	Action result = Plugin_Continue;
	Call_StartForward(ask);
	Call_PushStringEx(command, maxlen, SM_PARAM_STRING_COPY | SM_PARAM_STRING_UTF8, SM_PARAM_COPYBACK);
	Call_PushCell(maxlen);
	Call_Finish(result);
	return result != Plugin_Continue;
}
