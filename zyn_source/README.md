# ZYN — `jinsb 2.0` iOS 27 Tweak Development & Repo Guide

This guide explains what we build for **`jinsb 2.0`** on jailed **iOS 27.0.1**, how the runtime works under the hood, how our **ZYN** and **ZYN Test** repos are structured, and the exact step-by-step workflow to write, package, test, and ship new SpringBoard tweaks.

## What We Do

We build, test, and publish **live SpringBoard tweaks** written in JavaScript that run inside **`jinsb 2.0`** on jailed iOS 27 devices (tested on iPhone 16 / `iPhone17,3`, iOS 27.0.1).

- **No full jailbreak required:** `jinsb` establishes a temporary kernel read/write session at launch, sets up a Mach exception-port remote call channel into `SpringBoard`, and closes the kernel session once the bridge is up.
- **No respring required:** Tweaks hook Objective-C methods in `SpringBoard` live at runtime. Keeping `jinsb` alive in the background keeps the tweaks active; closing `jinsb` or respringing cleanly removes all hooks via a 4-second dead-man switch.
- **Zero-compile iteration:** Because tweaks are packaged as JSON bundles containing JavaScript (`script`), preferences (`prefs`), and base64 icons (`iconData`), we can edit, syntax-check, package, push to GitHub, and update directly inside `jinsb` in seconds.

## Repo Sources

We run a two-tier GitHub repo setup on **`NightVibes33/jinsb`**:

| Repo Name | Branch | Purpose | Raw `repo.json` URL |
| :--- | :--- | :--- | :--- |
| **ZYN** | `main` | Stable, verified tweaks | `https://raw.githubusercontent.com/NightVibes33/jinsb/main/public/repo.json` |
| **ZYN Test** | `test-notodayview` | Staging repo for the newest tweak under active testing | `https://raw.githubusercontent.com/NightVibes33/jinsb/test-notodayview/public/repo.json` |

### Current Tweaks

- **NoIslandActivities** (`com.nightvibes33.noisland`, ZYN Main) — Hides Dynamic Island Live Activities by hooking `SBSystemApertureWindow`, `SBSystemApertureContainerView`, `_SBSystemApertureGainMapView`, and `_SBSystemApertureMagiciansCurtainView`.
- **NoTodayView** (`com.nightvibes33.notodayview`, ZYN Main) — Disables the Home Screen Today View page and swipe-left overscroll across `SBIconScrollView`, `SBHomeScreenOverlayController`, `SBRootFolderView`, `SBRootFolderController`, and `SBTodayViewController`.
- **AppData** (`com.nightvibes33.appdata`, ZYN Test) — iOS 27 Liquid Glass (`UIGlassEffect`) edition of AppData triggered from any app icon's long-press context menu, with Manage actions (Badge, Clear Caches, Clear App Data, Reset Permissions, Offload), More Info (versions, URL schemes, entitlements), Containers (Bundle/Data + Filza), and App Groups.

## Repository Layout

```text
NightVibes33/jinsb/
├── zyn_source/
│   └── tweaks/
│       ├── AppData/
│       │   ├── package.json        # Tweak metadata + prefs schema
│       │   └── tweak.js            # Source JS executed in jinsb
│       ├── NoIsland/
│       └── NoTodayView/
└── public/
    ├── icon.png                    # Repo icon
    ├── repo.json                   # Repo index (format 1)
    ├── icons/
    │   └── <id>-<version>.png      # Versioned package icon
    └── packages/
        └── <id>-<version>.json     # Built package (metadata + iconData + script)
```

## Package & Repo Schema

### 1. Source Metadata (`zyn_source/tweaks/<Name>/package.json`)

```json
{
  "id": "com.nightvibes33.mytweak",
  "name": "MyTweak",
  "version": "1.0.0",
  "author": "ZYN",
  "description": "Short description shown in jinsb.",
  "section": "Utilities",
  "prefs": [
    {
      "key": "style",
      "title": "Style",
      "kind": "choice",
      "options": ["Dark", "Light"],
      "default": "Dark"
    },
    {
      "key": "enabled_feature",
      "title": "Enable Feature",
      "kind": "switch",
      "default": false
    },
    {
      "key": "note",
      "title": "Helper note shown in tweak settings.",
      "kind": "note"
    }
  ]
}
```

### 2. Built Package (`public/packages/<id>-<version>.json`)

Combines everything from `package.json` plus:
- `"icon"`: `"icons/<id>-<version>.png"`
- `"iconData"`: base64-encoded PNG bytes (embedded so `jinsb` always renders icons reliably)
- `"script"`: full string contents of `tweak.js`

### 3. Repo Index (`public/repo.json`)

Every package entry in `public/repo.json` **must** use `"file"` (relative path to `packages/<id>-<version>.json`), `"icon"` (relative path to `icons/<id>-<version>.png`), embedded `"iconData"`, and the **exact** `"sha256"` hex digest and `"size"` in bytes of the built package JSON file:

```json
{
  "format": 1,
  "name": "ZYN Test",
  "subtitle": "ZYN Test — staging",
  "icon": "icon.png",
  "iconData": "<base64>",
  "packages": [
    {
      "id": "com.nightvibes33.mytweak",
      "name": "MyTweak",
      "version": "1.0.0",
      "author": "ZYN",
      "description": "Short description shown in jinsb.",
      "section": "Utilities",
      "icon": "icons/com.nightvibes33.mytweak-1.0.0.png",
      "iconData": "<base64>",
      "file": "packages/com.nightvibes33.mytweak-1.0.0.json",
      "sha256": "<exact sha256 of packages/com.nightvibes33.mytweak-1.0.0.json>",
      "size": 12345
    }
  ]
}
```

## `jinsb` JavaScript Tweak API Reference

`jinsb`'s script engine (`jinsb/Script.m`) runs each tweak inside its own `JSContext` and bridges Objective-C calls over the remote SpringBoard channel via `RLProxy`.

| Global / Helper | Signature | What It Does |
| :--- | :--- | :--- |
| `cls(name)` | `cls("SBIconView")` | Looks up a class inside `SpringBoard` (returns `null` if missing). |
| `hook(cls, sel, fn)` | `hook("SBIconView", "applicationShortcutItems", function(self, orig) { ... })` | Hooks an instance method in `SpringBoard`. Prefix the class name with `+` (`"+ClassName"`) for class methods. Call `orig()` to invoke the original implementation. |
| `views(clsName)` | `views("SBSystemApertureWindow")` | Returns live `UIView` / `UIWindow` instances of a class currently in `SpringBoard`. |
| `pref(key, fallback)` | `pref("filza", false)` | Reads a user setting defined in `package.json`'s `prefs`. |
| `onPrefs(fn)` | `onPrefs(function() { ... })` | Runs when the user changes a preference in `jinsb`. |
| `onSwitch(fn)` | `onSwitch(function(on) { ... })` | Runs when the user toggles the tweak on/off in `jinsb`. Always clean up UI/state when `on === false`. |
| `after(sec, fn)` | `after(1.5, function() { ... })` | Schedules a callback on the tweak queue after `sec` seconds (guards against inactive tweaks). |
| `whenGone(obj, sel, arg)` | `whenGone(win, "setHidden:", 1)` | Registers cleanup inside `SpringBoard` if `jinsb` disconnects or is closed. |
| `device` | `device.model`, `device.system`, `device.width`, `device.height`, `device.scale` | Device info and screen metrics. |
| `log(msg)` | `log("[MyTweak] loaded")` | Prints to the `jinsb` console log as `[JS <bundle-id>] ...`. |

### Objective-C Calling Rules in JS

- **Selectors:** Replace every `:` with `_`.
  - `-[UIView setHidden:]` -> `view.setHidden_(true)`
  - `+[UIColor colorWithRed:green:blue:alpha:]` -> `cls("UIColor").colorWithRed_green_blue_alpha_(1, 1, 1, 0.5)`
  - `-[UIApplication openURL:options:completionHandler:]` -> `app.openURL_options_completionHandler_(url, null, null)`
- **Structs:** Pass flat JS arrays for `CGRect` (`[x, y, w, h]`), `CGPoint` / `CGSize` (`[w, h]`).
- **Pointer arguments (`NSError **`):** Pass `0` (`NULL`) rather than a JS object, e.g. `fm.contentsOfDirectoryAtPath_error_(path, 0)`.
- **Selector checks:** Always guard private/iOS-version-specific methods before calling them:
  ```js
  function hasSel(obj, sel) {
    if (!obj) return false;
    try { return !!obj.respondsToSelector_(sel); } catch (e) { return false; }
  }
  ```

## iOS 27.0.1 Rules & Hard-Won Gotchas

1. **Use Liquid Glass (`UIGlassEffect`), not `UIBlurEffect`:** For native iOS 27 floating sheets and pills, instantiate `cls("UIGlassEffect").effectWithStyle_(0)` (Regular) or `1` (Clear), optionally call `setInteractive_(true)` and `setTintColor_(color)`, and pass it to `UIVisualEffectView.alloc().initWithEffect_(eff)`.
2. **Reuse one persistent `UIWindow`:** Creating and tearing down `UIWindow` instances on every tap can leave dangling `whenGone` targets or steal key window focus. Create one `UIWindow` at `windowLevel = 2005`, call `whenGone(win, "setHidden:", 1)` once, and swap a single overlay subview in/out while toggling `win.setHidden_(false/true)`.
3. **Never rely solely on `LSApplicationProxy`:** On iOS 27.0.1, deprecated `LSApplicationProxy` often returns empty fields for sideloaded apps. Chain lookups in this order:
   `LSApplicationRecord` (`initWithBundleIdentifier:allowPlaceholder:error:`) -> `SBApplication.info()` (`SBApplicationInfo` / `FBSApplicationInfo`) -> `LSApplicationProxy` -> `<bundle>/Info.plist` -> container metadata plist scan (`/private/var/containers/Bundle/Application` and `/private/var/mobile/Containers/Data/Application` checking `.com.apple.mobile_container_manager.metadata.plist` for `MCMMetadataIdentifier`).
4. **Keep hooks minimal & lazy-install hot hooks:** Avoid hooking high-frequency UIKit methods like `UIControl.sendAction:to:forEvent:` at startup. Install them lazily the first time your UI actually opens, and gate execution on an active overlay + unique tag range.
5. **Log a one-line probe when debugging:** When a tweak depends on iOS 27 private classes, print a single structured log line (e.g. `[MyTweak] probe sb=1 info=1 rec=1 ...`) so one paste from the `jinsb` log immediately tells you which selector succeeded or failed.

## Step-by-Step: Build, Package, Test & Ship

### Step 1 — Create Your Tweak Source

Create `zyn_source/tweaks/<TweakName>/package.json` and `zyn_source/tweaks/<TweakName>/tweak.js` (wrap `tweak.js` in an IIFE `(function () { ... })();` and register an `onSwitch` handler).

### Step 2 — Check JS Syntax Before Packaging

Never push unvalidated JS into a repo package:

```bash
node --check zyn_source/tweaks/<TweakName>/tweak.js
```

### Step 3 — Package the Tweak & Update `public/repo.json`

Run this build script from the repo root to generate `public/packages/<id>-<ver>.json`, copy the versioned icon, embed `iconData`, and write the exact `sha256` and `size` into `public/repo.json`:

```python
import base64, hashlib, json, shutil

TWEAK_DIR = "zyn_source/tweaks/MyTweak"
ICON_SRC = "public/icons/com.nightvibes33.mytweak-1.0.0.png"

with open(f"{TWEAK_DIR}/package.json", encoding="utf-8") as f:
    meta = json.load(f)
with open(f"{TWEAK_DIR}/tweak.js", encoding="utf-8") as f:
    script = f.read()
with open(ICON_SRC, "rb") as f:
    icon_b64 = base64.b64encode(f.read()).decode("ascii")

pkg_id = meta["id"]
ver = meta["version"]
icon_rel = f"icons/{pkg_id}-{ver}.png"
pkg_rel = f"packages/{pkg_id}-{ver}.json"

pkg = {
    **meta,
    "icon": icon_rel,
    "iconData": icon_b64,
    "script": script,
}
raw = (json.dumps(pkg, indent=2) + "\n").encode("utf-8")
with open(f"public/{pkg_rel}", "wb") as f:
    f.write(raw)

sha = hashlib.sha256(raw).hexdigest()
size = len(raw)

with open("public/repo.json", encoding="utf-8") as f:
    repo = json.load(f)

entry = {
    "id": pkg_id,
    "name": meta["name"],
    "version": ver,
    "author": meta["author"],
    "description": meta["description"],
    "section": meta["section"],
    "icon": icon_rel,
    "iconData": icon_b64,
    "file": pkg_rel,
    "sha256": sha,
    "size": size,
}
repo["packages"] = [p for p in repo["packages"] if p["id"] != pkg_id] + [entry]

with open("public/repo.json", "w", encoding="utf-8") as f:
    json.dump(repo, f, indent=2)
    f.write("\n")

print(f"Packaged {pkg_id} {ver} ({size} bytes, sha256={sha})")
```

### Step 4 — Stage on ZYN Test First

Commit and push to **`test-notodayview`** (`ZYN Test`) so `ZYN` (`main`) stays clean while iterating:

```bash
git checkout test-notodayview
git add -A
git commit -m "MyTweak 1.0.0: initial staging build"
git push origin test-notodayview
```

### Step 5 — Test Live on Device in `jinsb`

1. Open **`jinsb 2.0`** -> **Sources** -> add or refresh **ZYN Test**.
2. Install or update the tweak and tap **Start** (wait for `=== ready ===`).
3. Check the console output:
   - `[HOOK] ... hooked (...)` confirms every selector matched in `SpringBoard` (watch for `no such method in SpringBoard - hook skipped`).
   - `[JS com.nightvibes33.<id>] ...` shows your tweak's runtime logs and any JS exceptions.
4. Test toggling the tweak off/on and closing `jinsb` to verify `onSwitch` and `whenGone` clean up cleanly.

### Step 6 — Promote to ZYN Main

Once the tweak is verified crash-free on **ZYN Test**, copy the finalized `zyn_source/tweaks/<Name>/`, `public/packages/<id>-<ver>.json`, and `public/icons/<id>-<ver>.png` onto **`main`**, add its entry (with exact `sha256` and `size`) to `main`'s `public/repo.json`, and push `origin main`.
