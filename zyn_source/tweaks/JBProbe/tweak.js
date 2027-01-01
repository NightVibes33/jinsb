// JBProbe 1.0.1 — Broad SpringBoard filesystem read/list/write probe
(function () {
  var VER = "1.0.1";

  function safe(fn, fb) {
    try {
      var r = fn();
      return r === undefined ? fb : r;
    } catch (e) {
      return fb;
    }
  }

  function strVal(obj) {
    if (obj === null || obj === undefined) return "";
    if (typeof obj === "string") return obj;
    return safe(function () { return String(obj.UTF8String()); }, safe(function () { return String(obj); }, ""));
  }

  function isNilObj(obj) {
    if (obj === null || obj === undefined) return true;
    if (typeof obj === "object" && "ptr" in obj && (obj.ptr === 0 || obj.ptr === "0x0" || obj.ptr === null)) return true;
    return false;
  }

  var fm = safe(function () { return cls("NSFileManager").defaultManager(); }, null);
  if (isNilObj(fm)) {
    log("[JBProbe] ERROR: NSFileManager unavailable");
    return;
  }

  log("[JBProbe] " + VER + " starting broad SpringBoard directory sweep");

  var paths = [
    "/",
    "/Applications",
    "/Library",
    "/System",
    "/System/Library",
    "/System/Library/CoreServices/SpringBoard.app",
    "/usr",
    "/bin",
    "/etc",
    "/tmp",
    "/var",
    "/private/var",
    "/private/var/tmp",
    "/private/var/jb",
    "/private/var/staged_system_apps",
    "/private/var/containers",
    "/private/var/containers/Bundle/Application",
    "/private/var/containers/Data/System",
    "/private/var/mobile",
    "/private/var/mobile/Documents",
    "/private/var/mobile/Downloads",
    "/private/var/mobile/Media",
    "/private/var/mobile/Media/DCIM",
    "/private/var/mobile/Media/Downloads",
    "/private/var/mobile/Library",
    "/private/var/mobile/Library/SpringBoard",
    "/private/var/mobile/Library/Preferences",
    "/private/var/mobile/Library/Caches",
    "/private/var/mobile/Library/Application Support",
    "/private/var/mobile/Library/Logs",
    "/private/var/mobile/Library/Themes",
    "/private/var/mobile/Containers",
    "/private/var/mobile/Containers/Data/Application",
    "/private/var/mobile/Containers/Shared/AppGroup"
  ];

  // Add runtime temp & main bundle directories if distinct
  var tmpDir = strVal(safe(function () { return fm.temporaryDirectory().path(); }, ""));
  if (tmpDir && paths.indexOf(tmpDir) === -1) paths.push(tmpDir);
  var bundleDir = strVal(safe(function () { return cls("NSBundle").mainBundle().bundlePath(); }, ""));
  if (bundleDir && paths.indexOf(bundleDir) === -1) paths.push(bundleDir);

  var forceWriteTest = {
    "/tmp": true,
    "/private/var/tmp": true,
    "/private/var/jb": true,
    "/private/var/mobile/Documents": true,
    "/private/var/mobile/Media": true,
    "/private/var/mobile/Library/SpringBoard": true,
    "/private/var/mobile/Library/Preferences": true,
    "/private/var/mobile/Library/Caches": true,
    "/private/var/mobile/Library/Application Support": true
  };
  if (tmpDir) forceWriteTest[tmpDir] = true;

  var listable = [];
  var writable = [];

  for (var i = 0; i < paths.length; i++) {
    var p = paths[i];
    var exists = !!safe(function () { return fm.fileExistsAtPath_(p); }, false);
    var readable = !!safe(function () { return fm.isReadableFileAtPath_(p); }, false);
    var canWriteFlag = !!safe(function () { return fm.isWritableFileAtPath_(p); }, false);

    var countStr = "-";
    if (exists) {
      var items = safe(function () { return fm.contentsOfDirectoryAtPath_error_(p, null); }, null);
      if (!isNilObj(items)) {
        var n = safe(function () { return Number(items.count()); }, 0);
        if (n > 0) {
          var sample = [];
          var lim = n < 4 ? n : 4;
          for (var j = 0; j < lim; j++) {
            sample.push(strVal(safe(function () { return items.objectAtIndex_(j); }, "")));
          }
          countStr = n + " [" + sample.join(", ") + (n > lim ? ", ..." : "") + "]";
          listable.push(p + " (" + n + ")");
        } else {
          countStr = "0";
        }
      } else {
        countStr = "list_err";
      }
    }

    var writeStr = "-";
    if ((exists && canWriteFlag) || forceWriteTest[p]) {
      var target = (p === "/" ? "" : p) + "/.zyn_jbprobe_test";
      var ok = !!safe(function () {
        var s = cls("NSString").stringWithUTF8String_("zyn_jbprobe_ok");
        return s.writeToFile_atomically_encoding_error_(target, false, 4, null);
      }, false);
      var cleaned = false;
      if (ok) {
        cleaned = !!safe(function () { return fm.removeItemAtPath_error_(target, null); }, false);
        writable.push(p);
      }
      writeStr = ok ? (cleaned ? "OK(cleaned)" : "OK(left)") : "NO";
    }

    log("[JBProbe] " + p + " | ex=" + (exists ? 1 : 0) + " r=" + (readable ? 1 : 0) + " w=" + (canWriteFlag ? 1 : 0) + " entries=" + countStr + " write=" + writeStr);
  }

  log("[JBProbe] SUMMARY listable (" + listable.length + "): " + (listable.length ? listable.join(" | ") : "none"));
  log("[JBProbe] SUMMARY writable (" + writable.length + "): " + (writable.length ? writable.join(" | ") : "none"));
  log("[JBProbe] done");
})();
