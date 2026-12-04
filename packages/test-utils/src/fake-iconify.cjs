const fs = require("node:fs");
const path = require("node:path");
const { getIcons } = require("@iconify/utils");

const iconSetsDir = path.join(path.dirname(require.resolve("@iconify/json/package.json")), "json");

const cache = new Map();
const customSets = new Map();

/** @type {{ calls: string[], failStatus: number | undefined, delayMs: number }} */
const state = { calls: [], failStatus: undefined, delayMs: 0 };

const loadSet = (prefix) => {
  if (customSets.has(prefix)) return customSets.get(prefix);
  if (!/^[a-z0-9-]+$/.test(prefix)) return null;
  if (!cache.has(prefix)) {
    const file = path.join(iconSetsDir, `${prefix}.json`);

    cache.set(prefix, fs.existsSync(file) ? require(file) : null);
  }
  return cache.get(prefix);
};

const json = (value) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const fakeFetch = async (input) => {
  const url = new URL(String(input));

  state.calls.push(url.toString());

  if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));

  if (state.failStatus) {
    return new Response("<html>Bad gateway</html>", { status: state.failStatus });
  }

  if (url.hostname === "api.iconify.design") {
    const prefix = url.pathname.slice(1).replace(/\.json$/, "");
    const set = loadSet(prefix);

    if (!set) return new Response("404", { status: 200 });

    const names = (url.searchParams.get("icons") ?? "").split(",");

    return json(getIcons(set, names, true));
  }

  if (url.hostname === "raw.githubusercontent.com") {
    const prefix = url.pathname.split("/").pop().replace(/\.json$/, "");
    const set = loadSet(prefix);

    return set ? json(set) : new Response("404: Not Found", { status: 404 });
  }

  return new Response("Not Found", { status: 404 });
};

module.exports = {
  fakeFetch,
  state,
  addSet: (set) => customSets.set(set.prefix, set),
  reset: () => {
    state.calls.length = 0;
    state.failStatus = undefined;
    state.delayMs = 0;
    customSets.clear();
  },
};

if (process.env.MONICON_FAKE_FETCH === "1") {
  globalThis.fetch = fakeFetch;
  process.on("exit", () => {
    if (process.env.MONICON_PRINT_FETCHES === "1") {
      console.log("FETCHES " + JSON.stringify(state.calls));
    }
  });
}
