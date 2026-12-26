var __module = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/module.ts
  var module_exports = {};
  __export(module_exports, {
    catalog: () => catalog,
    identify: () => identify,
    invoke: () => invoke,
    refresh: () => refresh
  });

  // node_modules/haku-sdk/lib/chunk-M73TU4LD.js
  var sandboxUnavailableModules = [
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "domain",
    "events",
    "fs",
    "fs/promises",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "wasi",
    "worker_threads",
    "zlib"
  ];
  var builtins = new RegExp(`^(node:.*|${sandboxUnavailableModules.map((name) => name.replace("/", "\\/")).join("|")})(\\/.*)?$`);
  function defineRuntimeModule(module) {
    return module;
  }

  // node_modules/haku-sdk/lib/extension.js
  function defineCapability(definition) {
    return definition;
  }

  // src/capabilities.ts
  var count = { type: "number" };
  var words = (maxLength) => ({ type: "string", maxLength });
  var time = { type: "string", maxLength: 32, nullable: true };
  var object = (properties) => ({ type: "object", required: Object.keys(properties), properties });
  var list = (maxItems, items) => ({ type: "array", maxItems, items });
  var most = { rows: 40, bars: 24 };
  var protection = defineCapability({
    name: "satorusaka.adguard-home.protection.v1",
    report: object({ state: { type: "string", maxLength: 8, enum: ["on", "paused", "off", "stopped"] }, until: time, readAt: words(32), gone: count, span: count, percent: { type: "number", nullable: true } }),
    actions: { pause: { args: object({ minutes: count }) }, extend: { args: object({ minutes: count }) }, resume: { args: object({}) } }
  });
  var blocked = defineCapability({
    name: "satorusaka.adguard-home.blocked.v1",
    report: object({ note: words(64), period: words(24), start: words(24), percent: count, blocked: count, requests: count, reply: count, bars: list(most.bars, object({ all: count, blocked: count })) }),
    actions: {}
  });
  var top = defineCapability({
    name: "satorusaka.adguard-home.top.v1",
    report: object({ title: words(32), note: words(64), period: words(24), items: list(most.rows, object({ name: words(128), count, share: count })) }),
    actions: {}
  });
  var recent = defineCapability({
    name: "satorusaka.adguard-home.recent.v1",
    report: object({ note: words(64), items: list(most.rows, object({ name: words(128), device: words(128), at: words(32) })) }),
    actions: {}
  });

  // src/module.ts
  var second = 1e3;
  var minute = 60 * second;
  var day = 24 * 60 * minute;
  var fresh = { status: 5 * second, log: 8 * second, stats: 30 * second, clients: 5 * minute };
  var server = "server";
  var lists = [
    { key: "top/blocked", label: "Most blocked sites", title: "Most blocked", icon: "block", from: "top_blocked_domains" },
    { key: "top/devices", label: "Busiest devices", title: "Busiest devices", icon: "devices", from: "top_clients" },
    { key: "top/visited", label: "Most visited sites", title: "Most visited", icon: "public", from: "top_queried_domains" }
  ];
  var sensors = [
    { key: "sensor/percent", label: "Blocked share", icon: "shield" },
    { key: "sensor/blocked", label: "Blocked requests", icon: "block" },
    { key: "sensor/requests", label: "Requests", icon: "dns" },
    { key: "sensor/reply", label: "Reply time", icon: "speed" }
  ];
  var base = (ctx) => (ctx.settings.address.includes("://") ? ctx.settings.address : `http://${ctx.settings.address}`).replace(/\/+$/, "");
  var send = (ctx, path, body) => ctx.fetch(`${base(ctx)}/control${path}`, body === void 0 ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body });
  var signingIn;
  var refused;
  async function signIn(ctx) {
    if (refused) throw ctx.keyRejected(refused);
    const response = await send(ctx, "/login", JSON.stringify({ name: ctx.settings.user, password: ctx.secret("password") }));
    if (response.status === 429) {
      const wait = Math.ceil(Number(response.headers["retry-after"] ?? 900) / 60);
      throw new Error(`AdGuard Home refuses sign-ins after too many wrong passwords. Try again in ${wait} min.`);
    }
    if (response.status === 400 || strange(response.status)) throw ctx.keyRejected(refused = "AdGuard Home doesn\u2019t know this user name and password.");
    if (!response.ok) throw new Error(response.status === 404 ? "There\u2019s no AdGuard Home at this address." : `AdGuard Home answered ${response.status}.`);
  }
  var strange = (status2) => status2 === 401 || status2 === 403;
  async function call(ctx, path, body) {
    let response = await send(ctx, path, body);
    if (strange(response.status)) {
      await (signingIn ??= signIn(ctx).finally(() => {
        signingIn = void 0;
      }));
      response = await send(ctx, path, body);
      if (strange(response.status)) throw new Error("AdGuard Home didn\u2019t keep the sign-in.");
    }
    const location = response.headers.location;
    if (response.status >= 300 && response.status < 400 && location) {
      if (/install\.html/.test(location)) throw new Error("Finish setting up AdGuard Home first.");
      const { origin } = new URL(location, base(ctx));
      throw new Error(origin === new URL(base(ctx)).origin ? "There\u2019s no AdGuard Home at this address." : `This address forwards to another. Use ${origin} instead.`);
    }
    if (response.status === 404) throw new Error("There\u2019s no AdGuard Home at this address.");
    return response;
  }
  async function get(ctx, path) {
    const response = await call(ctx, path);
    if (!response.ok) throw new Error(`AdGuard Home answered ${response.status}.`);
    return response.json().catch(() => {
      throw new Error("There\u2019s no AdGuard Home at this address.");
    });
  }
  var kept = /* @__PURE__ */ new Map();
  function keep(ctx, what, read) {
    const known = kept.get(what);
    if (known && ctx.now() - known.at < fresh[what]) return known.answer;
    const answer = read();
    kept.set(what, { at: ctx.now(), answer });
    answer.catch(() => {
      if (kept.get(what)?.answer === answer) kept.delete(what);
    });
    return answer;
  }
  var status = (ctx) => keep(ctx, "status", async () => {
    const found = await get(ctx, "/status");
    if (typeof found.protection_enabled !== "boolean") throw new Error("There\u2019s no AdGuard Home at this address.");
    return { ...found, at: ctx.now() };
  });
  var statistics = (ctx) => keep(ctx, "stats", async () => {
    const { enabled } = await get(ctx, "/stats/config");
    if (!enabled) return null;
    const response = await call(ctx, `/stats?recent=${day}`);
    return response.ok ? response.json() : get(ctx, "/stats");
  });
  var blockedReasons = ["FilteredBlackList", "FilteredBlockedService", "FilteredSafeBrowsing", "FilteredParental"];
  var both = true;
  var log = (ctx) => keep(ctx, "log", async () => {
    const { enabled } = await get(ctx, "/querylog/config");
    if (!enabled) return null;
    const query = `/querylog?limit=100&${blockedReasons.map((reason) => `reason=${reason}`).join("&")}`;
    let response = await call(ctx, both ? `${query}&response_status=blocked` : query);
    if (both && response.status === 400) response = await call(ctx, (both = false, query));
    if (!response.ok) throw new Error(`AdGuard Home answered ${response.status} for its query log.`);
    const { data } = await response.json();
    return (data ?? []).filter(({ reason }) => blockedReasons.includes(reason));
  });
  var devices = (ctx) => keep(ctx, "clients", async () => {
    const { clients, auto_clients } = await get(ctx, "/clients");
    return new Map([...(auto_clients ?? []).filter(({ name }) => name).map(({ ip, name }) => [ip, name]), ...(clients ?? []).flatMap(({ name, ids }) => ids.map((id) => [id, name]))]);
  });
  var pause;
  async function pausing(ctx, left, at) {
    pause ??= await ctx.store.get("pause") ?? null;
    const until = at + left;
    if (!pause || Math.abs(pause.until - until) > 5 * second) await ctx.store.set("pause", pause = { until, span: left });
    return pause;
  }
  var iso = (at) => new Date(at).toISOString();
  var sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  var rounded = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;
  function figures(stats) {
    const asked = stats.dns_queries.slice(-most.bars), at = stats.dns_queries.length - asked.length;
    const blocked2 = asked.map((_, index) => sum([stats.blocked_filtering, stats.replaced_safebrowsing, stats.replaced_parental].map((kind) => kind?.[at + index] ?? 0)));
    const requests = sum(asked), stopped = sum(blocked2), reply = stats.avg_processing_time * 1e3;
    return { asked, blocked: blocked2, requests, stopped, percent: requests ? rounded(stopped / requests * 100, 1) : 0, reply: rounded(reply, reply < 10 ? 1 : 0) };
  }
  var span = (count2, unit) => unit === "hours" && count2 > 24 && count2 % 24 === 0 ? `${count2 / 24} days` : count2 === 1 ? unit === "hours" ? "1 hour" : "1 day" : `${count2} ${unit}`;
  var off = "Statistics are off in AdGuard Home.";
  async function protectionReport(ctx) {
    const { protection_enabled: on, protection_disabled_duration: left, running, at } = await status(ctx);
    const stats = await statistics(ctx).catch(() => null);
    const state = !running ? "stopped" : on ? "on" : left > 0 ? "paused" : "off";
    const now = state === "paused" ? await pausing(ctx, left, at) : null;
    const percent = stats && figures(stats).requests ? figures(stats).percent : null;
    return { state, until: now && iso(now.until), readAt: iso(at), gone: now ? Math.max(0, Math.round((now.span - (now.until - at)) / second)) : 0, span: now ? Math.round(now.span / second) : 0, percent };
  }
  function blockedReport(stats) {
    if (!stats) return { note: off, period: "", start: "", percent: 0, blocked: 0, requests: 0, reply: 0, bars: [] };
    const { asked, blocked: blocked2, requests, stopped, percent, reply } = figures(stats);
    const peak = Math.max(1, ...asked), period = span(asked.length, stats.time_units);
    return {
      note: "",
      period,
      start: `${period} ago`,
      percent,
      blocked: stopped,
      requests,
      reply,
      bars: asked.map((all, index) => ({ all: rounded(all / peak * 100, 1), blocked: rounded(blocked2[index] / peak * 100, 1) }))
    };
  }
  async function topReport(ctx, { title, from }, stats) {
    if (!stats) return { title, note: off, period: "", items: [] };
    const names = from === "top_clients" ? await devices(ctx).catch(() => void 0) : void 0;
    const found = (stats[from] ?? []).flatMap((entry) => Object.entries(entry)).slice(0, most.rows);
    return {
      title,
      note: found.length ? "" : "Nothing yet.",
      period: span(stats.dns_queries.length, stats.time_units),
      items: found.map(([id, count2]) => ({ name: (names?.get(id) ?? id).slice(0, 128) || "Unknown", count: count2, share: rounded(count2 / Math.max(1, found[0][1]) * 100, 1) }))
    };
  }
  async function recentReport(ctx) {
    const found = await log(ctx);
    if (!found) return { note: "The query log is off in AdGuard Home.", items: [] };
    const names = await devices(ctx).catch(() => void 0);
    const items = /* @__PURE__ */ new Map();
    for (const { question, client, client_id, client_info, time: time2 } of found) {
      const id = `${question.name} ${client_id || client}`;
      if (!items.has(id)) items.set(id, { name: question.name.slice(0, 128), device: (client_info?.name || names?.get(client_id || client) || names?.get(client) || client_id || client).slice(0, 128), at: iso(Date.parse(time2)) });
    }
    return { note: items.size ? "" : "Nothing blocked lately.", items: [...items.values()].slice(0, most.rows) };
  }
  function sensorValue(key, stats) {
    if (!stats) return null;
    const { percent, stopped, requests, reply } = figures(stats);
    switch (key) {
      case "sensor/percent":
        return { value: percent, unit: "%", digits: 1 };
      case "sensor/blocked":
        return { value: stopped, digits: 0 };
      case "sensor/requests":
        return { value: requests, digits: 0 };
      default:
        return { value: reply, unit: "ms", digits: reply < 10 ? 1 : 0 };
    }
  }
  var part = async (ctx, work) => work.catch((error) => {
    ctx.log("warn", error.message);
    return null;
  });
  var { identify, catalog, refresh, invoke } = defineRuntimeModule({
    async identify(ctx) {
      const response = await ctx.fetch(`${base(ctx)}/apple/doh.mobileconfig`);
      const text = await response.text();
      return /no host in query parameters and no server_name/.test(text) || /PayloadType/.test(text) && /dnsSettings/.test(text) ? "AdGuard Home" : null;
    },
    async catalog(ctx) {
      kept.clear();
      await status(ctx);
      return [
        { key: server, label: "AdGuard Home", icon: "shield", order: 0, capabilities: [protection.name, blocked.name, recent.name] },
        ...lists.map(({ key, label, icon }, order) => ({ key, label, icon, order: order + 1, partOf: server, capabilities: [top.name], ...order ? {} : { default: true } })),
        ...sensors.map(({ key, label, icon }, order) => ({ key, label, icon, order: order + 4, partOf: server, capabilities: ["sensor.number.v1"] }))
      ];
    },
    async refresh(ctx, keys) {
      await status(ctx);
      const reports = await Promise.all(keys.map(async (key) => {
        if (key === server) return Promise.all([
          protectionReport(ctx).then((value) => ({ key, capability: protection.name, value })),
          part(ctx, statistics(ctx).then(blockedReport)).then((value) => ({ key, capability: blocked.name, value })),
          part(ctx, recentReport(ctx)).then((value) => ({ key, capability: recent.name, value }))
        ]);
        const list2 = lists.find((list3) => list3.key === key);
        if (list2) return [{ key, capability: top.name, value: await part(ctx, statistics(ctx).then((stats) => topReport(ctx, list2, stats))) }];
        return [{ key, capability: "sensor.number.v1", value: await part(ctx, statistics(ctx).then((stats) => sensorValue(key, stats))) }];
      }));
      return reports.flat();
    },
    async invoke(ctx, { key, capability, action, args }) {
      if (key !== server || capability !== protection.name) return "declined";
      const asked = Number(args.minutes) * minute;
      if (action !== "resume" && !(asked >= minute && asked <= day)) return "declined";
      if (action === "extend") kept.delete("status");
      const { protection_enabled, protection_disabled_duration: left } = await status(ctx);
      if (action === "extend" && (protection_enabled || !left)) return "declined";
      const duration = action === "extend" ? Math.min(day, left + asked) : asked;
      const response = await call(ctx, "/protection", JSON.stringify(action === "resume" ? { enabled: true } : { enabled: false, duration }));
      if (!response.ok) {
        ctx.log("warn", `AdGuard Home answered ${response.status} to ${action}.`);
        return "declined";
      }
      kept.delete("status");
      await ctx.resources.reload();
      return "accepted";
    }
  });
  return __toCommonJS(module_exports);
})();
