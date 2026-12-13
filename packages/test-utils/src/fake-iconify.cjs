const fs = require("node:fs");
const path = require("node:path");

/**
 * @iconify/utils is ESM-only: load it with import(), which works without require(esm), on the
 * first request
 * @type {Promise<typeof import("@iconify/utils")> | undefined}
 */
let iconifyUtils;
const loadIconifyUtils = () => (iconifyUtils ??= import("@iconify/utils"));

const iconSetsDir = path.join(path.dirname(require.resolve("@iconify/json/package.json")), "json");

const cache = new Map();
const customSets = new Map();

/**
 * - `failStatus`: answer with this status, for the first `failTimes` requests when that is set
 * - `delayMs`: wait before answering; `hang`: never answer; `stallBody`: send the headers and the
 *   start of the body of full collections, then nothing
 * - `aborted`: the URLs of requests aborted through their signal
 * @type {{ calls: string[], aborted: string[], failStatus: number | undefined, failTimes: number | undefined, failures: number, delayMs: number, hang: boolean, stallBody: boolean }}
 */
const state = {
  calls: [],
  aborted: [],
  failStatus: undefined,
  failTimes: undefined,
  failures: 0,
  delayMs: 0,
  hang: false,
  stallBody: false,
};

/** A 200 response whose body sends its first bytes, then stalls until `signal` aborts */
const stalledResponse = (url, signal) => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"prefix":'));

      signal?.addEventListener(
        "abort",
        () => {
          state.aborted.push(url);
          controller.error(abortError(signal));
        },
        { once: true }
      );
    },
  });

  return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
};

const abortError = (signal) =>
  signal.reason ?? Object.assign(new Error("This operation was aborted"), { name: "AbortError" });

/** Wait `ms` (forever when `ms` is Infinity), rejecting as `fetch` does when `signal` aborts */
const wait = (ms, url, signal) =>
  new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      state.aborted.push(url);
      reject(abortError(signal));
    };

    const timer = ms === Infinity ? undefined : setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    if (signal?.aborted) return onAbort();

    signal?.addEventListener("abort", onAbort, { once: true });
  });

const loadSet = (prefix) => {
  if (customSets.has(prefix)) return customSets.get(prefix);
  if (!/^[a-z0-9-]+$/.test(prefix)) return null;
  if (!cache.has(prefix)) {
    const file = path.join(iconSetsDir, `${prefix}.json`);

    cache.set(prefix, fs.existsSync(file) ? require(file) : null);
  }
  return cache.get(prefix);
};

/** The SVG of one icon at `/<prefix>/<name>.svg`, as Iconify serves it; a 404 for anything else */
const svgResponse = async (pathname) => {
  const { getIconData, iconToHTML, iconToSVG } = await loadIconifyUtils();
  const [, prefix, name] = /^\/([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/.exec(pathname) ?? [];
  const set = prefix ? loadSet(prefix) : null;
  const icon = set ? getIconData(set, name) : null;

  if (!icon) return new Response("404", { status: 404 });

  const { attributes, body } = iconToSVG(icon, { height: "auto" });

  return new Response(iconToHTML(body, attributes), {
    status: 200,
    headers: { "content-type": "image/svg+xml" },
  });
};

/** The sets `/search` looks in without a `prefix`: loading every set would take seconds */
const searchedSets = ["mdi", "lucide"];

/**
 * `/search` as Iconify answers it: the names of the icons and aliases that contain `query`, at
 * least 32 of them (Iconify's minimum `limit`), and a 400 without a query
 */
const searchResponse = (params) => {
  const query = (params.get("query") ?? "").toLowerCase();

  if (!query) return new Response("Bad request", { status: 400 });

  const limit = Math.max(Number(params.get("limit") ?? 64), 32);
  const prefixes = params.get("prefix") ? [params.get("prefix")] : searchedSets;

  const icons = prefixes.flatMap((prefix) => {
    const set = loadSet(prefix);
    const names = set ? [...Object.keys(set.icons), ...Object.keys(set.aliases ?? {})] : [];

    return names.filter((name) => name.includes(query)).map((name) => `${prefix}:${name}`);
  });

  return json({
    icons: icons.slice(0, limit),
    total: icons.length,
    limit,
    start: 0,
    collections: {},
    request: Object.fromEntries(params),
  });
};

const json = (value) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const fakeFetch = async (input, init) => {
  const url = new URL(String(input instanceof Request ? input.url : input));
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);

  state.calls.push(url.toString());

  if (state.hang) await wait(Infinity, url.toString(), signal);
  else if (state.delayMs) await wait(state.delayMs, url.toString(), signal);

  if (state.failStatus && (state.failTimes === undefined || state.failures < state.failTimes)) {
    state.failures++;
    return new Response("<html>Bad gateway</html>", { status: state.failStatus });
  }

  if (url.hostname === "api.iconify.design" && url.pathname.endsWith(".svg")) {
    return svgResponse(url.pathname);
  }

  if (url.hostname === "api.iconify.design" && url.pathname === "/search") {
    return searchResponse(url.searchParams);
  }

  if (url.hostname === "api.iconify.design") {
    const prefix = url.pathname.slice(1).replace(/\.json$/, "");
    const set = loadSet(prefix);

    if (!set) return new Response("404", { status: 200 });

    const names = (url.searchParams.get("icons") ?? "").split(",");
    const { getIcons } = await loadIconifyUtils();

    return json(getIcons(set, names, true));
  }

  if (url.hostname === "raw.githubusercontent.com") {
    if (state.stallBody) return stalledResponse(url.toString(), signal);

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
    state.aborted.length = 0;
    state.failStatus = undefined;
    state.failTimes = undefined;
    state.failures = 0;
    state.delayMs = 0;
    state.hang = false;
    state.stallBody = false;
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
