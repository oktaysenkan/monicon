// Preloaded into every process of an app under test: answers its network requests without the
// network. `MONICON_TEST_NETWORK` names a JSON file the test writes, read on every request, so a
// test can take Iconify down while the app runs: `{ "iconify": "up" | "down" | "hang" }`.
const fs = require("node:fs");
const path = require("node:path");
const fakeIconify = require("@monicon/test-utils/fake-iconify");

/** Files served for the URLs the example apps' loaders fetch, other than Iconify's */
const files = {
  "https://gist.githubusercontent.com/oktaysenkan/39681ecdb066dc44c52fa840dacc7562/raw/6aa7b8f8bf9d806742be0e1c4759809391d00bcd/icons.json":
    "gist-icons.json",
};

const iconifyState = () => {
  const file = process.env.MONICON_TEST_NETWORK;

  if (!file || !fs.existsSync(file)) return "up";

  return JSON.parse(fs.readFileSync(file, "utf8")).iconify ?? "up";
};

const testFetch = async (input, init) => {
  const file = files[String(input instanceof Request ? input.url : input)];

  if (file) {
    return new Response(fs.readFileSync(path.join(__dirname, "../fixtures", file)), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const state = iconifyState();

  // Down: every attempt answers 503. Hang: no answer until the request is aborted
  fakeIconify.state.failStatus = state === "down" ? 503 : undefined;
  fakeIconify.state.hang = state === "hang";

  return fakeIconify.fakeFetch(input, init);
};

// Keep this fetch even when the app installs its own, as Expo's dev server does: no request of
// the app reaches the network
Object.defineProperty(globalThis, "fetch", {
  configurable: false,
  get: () => testFetch,
  set: () => {},
});
