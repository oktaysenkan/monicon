# Monicon

Monicon turns icon names into icon files for an app: React, Vue, Svelte, Qwik and React Native components, or plain SVG files. It fetches icons from Iconify or from user-defined sources, and writes the files before or during a build.

## Language

**Icon**:
One drawable image with a **name**, an SVG body and a viewBox (width, height, left, top). Plugins receive icons; they never see icon sets.
_Avoid_: glyph, symbol

**Icon name**:
The `prefix:name` string that identifies an icon, such as `mdi:home`. Anything without exactly one `:` is invalid. Parsed, it has a **prefix** and a name; "name" alone means the part after the `:` (`home`).
_Avoid_: icon id, icon key

**Prefix**:
The part of an icon name before the `:`. It names a **collection** (`mdi`) or a **loader** (`local`).
_Avoid_: namespace, set name

**Collection**:
A named group of icons published by Iconify, such as `mdi` or `lucide`. Users request single icons from a collection (`icons`) or the whole collection (`collections`).
_Avoid_: icon pack, library

**Icon set**:
Iconify's JSON document for a collection, or for the part of it that was requested. It holds icon bodies and aliases. Icon sets are an input to the engine; they never leave it.
_Avoid_: collection JSON

**Loader**:
A user-selected source of icons other than Iconify. It returns a map of names to SVG documents, and its icons get the loader's config key as their prefix. Built-in loaders read a local folder, remote SVG URLs or a JSON file of SVGs.
_Avoid_: source, provider

**Plugin**:
A user-selected step that turns the collected icons into files, through **hooks**. Built-in plugins generate components for each framework, plain SVG files, clean output folders or log debug information.
_Avoid_: generator, transformer

**Hook**:
One of a plugin's functions that the engine calls at a fixed point of a **generation**: `onPluginsLoad`, `beforeGenerate`, `generate`, `afterGenerate`, `beforeWriteFiles`, `afterWriteFiles`.
_Avoid_: callback, lifecycle method

**Generation**:
One run from a resolved config to written files: collect icons, run the plugin hooks, write the files. Generations in one process run one at a time.
_Avoid_: build, run (when the generation is meant)

**Issue**:
An icon the engine skipped, with the reason: the icon was not found, its collection is unknown, or a loader returned something that is not an SVG. An issue is logged as a warning and does not stop the generation.
_Avoid_: warning (for the value itself), soft error

**Monicon error**:
A failure that stops a generation and reaches the caller, with a stable name such as `InvalidIconNameError` or `IconSetFetchError`.
_Avoid_: exception

**Engine**:
The part of `@monicon/core` that resolves the config, collects icons, runs the plugins and writes files. It is the only part that runs Effects; built-in loaders use only Effect's `Result`.
_Avoid_: core (when the engine is meant, not the package)

**Facade**:
The Promise API through which everything outside the engine uses it: `bootstrap()` and the helpers built on it. Bundler packages and the CLI only talk to the facade.
_Avoid_: wrapper, runtime

## Relationships

- An **icon name** has one **prefix**; the prefix names either a **collection** or a **loader**.
- A **generation** collects **icons** from **icon sets** and **loaders**, then passes them to every **plugin**.
- A **generation** either produces files, possibly with **issues**, or stops with one **Monicon error**.
- The **facade** starts **generations**; in watch mode it starts a new one for every config change.

## Example dialogue

> **Dev:** "If someone asks for `mdi:does-not-exist`, does the build fail?"
> **Maintainer:** "No. The `mdi` **icon set** comes back without that **icon**, so the **generation** records an `IconNotFound` **issue** and goes on. Only a **Monicon error**, like a 502 from Iconify after retries, stops it."

## Flagged ambiguities

- "Collection" was used both for Iconify collections and for what a **loader** returns ("local collection", "JSON collection" in the loader names). In the domain, a **collection** is always Iconify's; a loader returns icons. The built-in loader names stay as they are because they are public API.
- "Core" means the `@monicon/core` package. Use **engine** for the part that generates icons, since the package also ships the plugins and loaders.
