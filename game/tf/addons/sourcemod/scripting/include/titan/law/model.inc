// Target model checks of a LawCompiledFilter (law/filter.inc) for
// Law_CompiledMatches (law/match.inc): the model path, exact or contains, and
// the model scale, so a rule can name "giant robot Soldiers" by their model
// (titantf/titan#358). Part of the frozen law interface, included by <titan/law>.
#if defined _titan_law_model_included
 #endinput
#endif
#define _titan_law_model_included

/** `model` against a model rule (`flags`: bit0 contains, bit1 case-sensitive). */
stock bool Law_ModelRuleMatches(const char[] model, const char[] rule, int flags)
{
	bool caseSensitive = (flags & 2) != 0;
	return (flags & 1) != 0 ? StrContains(model, rule, caseSensitive) != -1 : StrEqual(model, rule, caseSensitive);
}

/**
 * The target's model against the filter's `target.model`, true without one.
 * A robot's model is its custom model (MvM sets it) or its own one; either counts.
 */
stock bool Law_TargetModelMatches(LawPlayerFilter target, int client)
{
	if (target.model[0] == '\0')
	{
		return true;
	}
	char model[PLATFORM_MAX_PATH];
	if (HasEntProp(client, Prop_Send, "m_iszCustomModel"))
	{
		GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
		if (model[0] != '\0' && Law_ModelRuleMatches(model, target.model, target.modelFlags))
		{
			return true;
		}
	}
	GetClientModel(client, model, sizeof(model));
	return Law_ModelRuleMatches(model, target.model, target.modelFlags);
}

/** The target's model scale (m_flModelScale), 1.0 when it has none. */
stock float Law_ModelScale(int client)
{
	return HasEntProp(client, Prop_Send, "m_flModelScale") ? GetEntPropFloat(client, Prop_Send, "m_flModelScale") : 1.0;
}
