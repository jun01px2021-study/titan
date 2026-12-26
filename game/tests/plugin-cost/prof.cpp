// Times every call SourceMod makes into a plugin (titantf/titan#2204). A SourceMod extension that only the throwaway
// server of game/tests/plugin-cost.sh loads; no real server has it.
//
// SourcePawn tells a profiling tool (IProfilingTool, the same door `sm prof` uses) when each public function of a plugin
// starts and ends: forwards, timers, frame hooks, SDKHooks, events, commands and database answers all go through there.
// This tool keeps for each function its calls, its time with and without other plugins' calls inside, and its longest
// call; and for each plugin its time in every server frame.
//
// `sm exts load titan_cost` starts it. It measures PLUGIN_COST_SECONDS, writes PLUGIN_COST_OUT and turns itself off.
#include "smsdk_ext.h"

#include <dlfcn.h>
#include <link.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <x86intrin.h>

#include <algorithm>
#include <string>
#include <unordered_map>
#include <vector>

using namespace SourcePawn;

namespace {

double Now() {
	timespec t;
	clock_gettime(CLOCK_MONOTONIC, &t);
	return t.tv_sec + t.tv_nsec / 1e9;
}

struct Plugin {
	std::string name;
	uint64_t calls = 0, self = 0, frame = 0, worst_frame = 0;
	uint32_t busy_frames = 0;
};

struct Function {
	std::string name;
	size_t plugin;
	uint64_t calls = 0, self = 0, total = 0, worst_self = 0, worst_total = 0;
};

struct Scope {
	Function *function;  // null: SourceMod's own part of a call
	uint64_t start, inside;
};

struct Slow {
	double at;
	const Function *function;
	uint64_t self, total;
};

class Cost final : public IProfilingTool {
public:
	const char *Name() override { return "titan"; }
	const char *Description() override { return "Time of each plugin function"; }
	void RenderHelp(void (*)(const char *, ...)) override {}
	bool Start() override { return true; }
	void Stop(void (*)(const char *, ...)) override {}
	void Dump() override {}
	bool IsActive() override { return on; }
	bool IsAttached() override { return true; }

	void EnterScope(const char *, const char *name) override {
		Function *function = !name || !strcmp(name, "EnterJIT") ? nullptr : Find(name);
		scopes.push_back({function, __rdtsc(), 0});
	}

	void LeaveScope() override {
		if (scopes.empty())
			return;
		Scope scope = scopes.back();
		scopes.pop_back();
		if (!scope.function) {
			if (!scopes.empty())
				scopes.back().inside += scope.inside;
			return;
		}
		uint64_t total = __rdtsc() - scope.start;
		uint64_t self = total > scope.inside ? total - scope.inside : 0;
		if (!scopes.empty())
			scopes.back().inside += total;
		Function &f = *scope.function;
		f.calls++;
		f.self += self;
		f.total += total;
		f.worst_self = std::max(f.worst_self, self);
		f.worst_total = std::max(f.worst_total, total);
		Plugin &p = plugins[f.plugin];
		p.calls++;
		p.self += self;
		p.frame += self;
		if (self > slow_from && slow.size() < 5000)
			slow.push_back({Now() - began, &f, self, total});
	}

	void Begin(double seconds, const char *file) {
		out = file;
		until = seconds;
		// How many ticks a millisecond has: taken over the whole time in the end, 20 ms are enough for slow_from.
		double a = Now();
		uint64_t ticks = __rdtsc();
		while (Now() - a < 0.02) {
		}
		slow_from = (uint64_t)((__rdtsc() - ticks) / ((Now() - a) * 1000));
		began = Now();
		began_ticks = __rdtsc();
		on = true;
	}

	bool Frame() {
		uint64_t all = 0;
		for (Plugin &p : plugins) {
			if (p.frame) {
				all += p.frame;
				p.busy_frames++;
				p.worst_frame = std::max(p.worst_frame, p.frame);
				p.frame = 0;
			}
		}
		frames.push_back(all);
		return Now() - began < until;
	}

	void Write() {
		on = false;
		double span = Now() - began, tick = span * 1000 / (double)(__rdtsc() - began_ticks);  // ms
		FILE *f = fopen(out.c_str(), "w");
		if (!f)
			return;
		fprintf(f, "span\t%.3f\t%zu\n", span, frames.size());
		for (const Plugin &p : plugins)
			fprintf(f, "plugin\t%s\t%llu\t%.6f\t%.6f\t%u\n", p.name.c_str(), (unsigned long long)p.calls, p.self * tick, p.worst_frame * tick, p.busy_frames);
		for (const auto &one : functions) {
			const Function &g = *one.second;
			fprintf(f, "function\t%s\t%s\t%llu\t%.6f\t%.6f\t%.6f\t%.6f\n", plugins[g.plugin].name.c_str(), g.name.c_str(), (unsigned long long)g.calls,
				g.self * tick, g.total * tick, g.worst_self * tick, g.worst_total * tick);
		}
		for (const Slow &s : slow)
			fprintf(f, "slow\t%.3f\t%s\t%s\t%.4f\t%.4f\n", s.at, plugins[s.function->plugin].name.c_str(), s.function->name.c_str(), s.self * tick, s.total * tick);
		std::sort(frames.begin(), frames.end());
		for (int part : {500, 900, 950, 990, 999, 1000})
			fprintf(f, "frames\t%.1f\t%.4f\n", part / 10.0, frames.empty() ? 0 : frames[std::min(frames.size() - 1, frames.size() * part / 1000)] * tick);
		fclose(f);
	}

private:
	// SourcePawn keeps the name at one address as long as the plugin is loaded; the text is compared in case another
	// plugin got the address since.
	Function *Find(const char *name) {
		Function *&known = by_address[name];
		if (known && !strcmp(name, full[known].c_str()))
			return known;
		Function *&one = functions[name];
		if (!one) {
			const char *split = strstr(name, "::");
			std::string plugin = split ? std::string(name, split - name) : "?";
			one = new Function{split ? split + 2 : name, PluginOf(plugin)};
			full[one] = name;
		}
		return known = one;
	}

	size_t PluginOf(const std::string &name) {
		for (size_t i = 0; i < plugins.size(); i++) {
			if (plugins[i].name == name)
				return i;
		}
		plugins.emplace_back();
		plugins.back().name = name;
		return plugins.size() - 1;
	}

	bool on = false;
	double began = 0, until = 0;
	uint64_t began_ticks = 0, slow_from = ~0ull;
	std::string out;
	std::vector<Plugin> plugins;
	std::vector<Scope> scopes;
	std::vector<uint64_t> frames;
	std::vector<Slow> slow;
	std::unordered_map<const char *, Function *> by_address;
	std::unordered_map<std::string, Function *> functions;
	std::unordered_map<const Function *, std::string> full;
};

Cost g_cost;
ISourcePawnEngine2 *g_engine = nullptr;

int SourcePawnFile(dl_phdr_info *info, size_t, void *to) {
	const char *file = info->dlpi_name ? strrchr(info->dlpi_name, '/') : nullptr;
	if (!file || strncmp(file, "/sourcepawn.", 12))
		return 0;
	*static_cast<std::string *>(to) = info->dlpi_name;
	return 1;
}

ISourcePawnEngine2 *Engine() {
	std::string file;
	dl_iterate_phdr(SourcePawnFile, &file);
	void *lib = file.empty() ? nullptr : dlopen(file.c_str(), RTLD_NOW | RTLD_NOLOAD);
	auto factory = lib ? reinterpret_cast<GetSourcePawnFactoryFn>(dlsym(lib, "GetSourcePawnFactory")) : nullptr;
	ISourcePawnFactory *made = factory ? factory(0x0207) : nullptr;
	ISourcePawnEnvironment *environment = made ? made->CurrentEnvironment() : nullptr;
	return environment ? environment->APIv2() : nullptr;
}

void Off() {
	if (g_engine) {
		g_engine->DisableProfiling();
		g_engine->SetProfilingTool(nullptr);
		g_engine = nullptr;
	}
}

void OnFrame(bool) {
	if (g_engine && !g_cost.Frame()) {
		Off();
		g_cost.Write();
	}
}

class Extension final : public SDKExtension {
	bool SDK_OnLoad(char *error, size_t length, bool) override {
		const char *seconds = getenv("PLUGIN_COST_SECONDS"), *out = getenv("PLUGIN_COST_OUT");
		g_engine = Engine();
		if (!seconds || !out || !g_engine) {
			snprintf(error, length, "%s", g_engine ? "no PLUGIN_COST_SECONDS or PLUGIN_COST_OUT" : "SourcePawn is not found");
			g_engine = nullptr;
			return false;
		}
		g_pSM->AddGameFrameHook(OnFrame);
		g_cost.Begin(atof(seconds), out);
		g_engine->SetProfilingTool(&g_cost);
		g_engine->EnableProfiling();
		return true;
	}

	void SDK_OnUnload() override {
		Off();
		g_pSM->RemoveGameFrameHook(OnFrame);
	}
} g_extension;

}  // namespace

SMEXT_LINK(&g_extension);
