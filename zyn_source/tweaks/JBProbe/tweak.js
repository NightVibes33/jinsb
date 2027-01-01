// JBProbe 1.0.0 — Read/write filesystem probe for /private/var/jb & /private/var/mobile in jinsb
(function () {
  var VER = "1.0.0";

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

  function checkPath(fm, p) {
    var exists = !!safe(function () { return fm.fileExistsAtPath_(p); }, false);
    var readable = !!safe(function () { return fm.isReadableFileAtPath_(p); }, false);
    var writable = !!safe(function () { return fm.isWritableFileAtPath_(p); }, false);
    var countStr = "-";
    if (exists && readable) {
      var items = safe(function () { return fm.contentsOfDirectoryAtPath_error_(p, null); }, null);
      if (items) {
        var n = safe(function () { return Number(items.count()); }, 0);
        var sample = [];
        var lim = n < 6 ? n : 6;
        for (var i = 0; i < lim; i++) {
          sample.push(strVal(safe(function () { return items.objectAtIndex_(i); }, "")));
        }
        countStr = n + (sample.length ? " [" + sample.join(", ") + (n > lim ? ", ..." : "") + "]" : "");
      } else {
        countStr = "list_err";
      }
    }
    log("[JBProbe] " + p + " | exists=" + exists + " r=" + readable + " w=" + writable + " entries=" + countStr);
  }

  function testWrite(fm, dirPath, fileName) {
    var target = dirPath + "/" + fileName;
    var ok = !!safe(function () {
      var s = cls("NSString").stringWithUTF8String_("zyn_jbprobe_ok");
      return s.writeToFile_atomically_encoding_error_(target, true, 4, null);
    }, false);
    var cleaned = false;
    if (ok) {
      cleaned = !!safe(function () { return fm.removeItemAtPath_error_(target, null); }, false);
    }
    log("[JBProbe] writeTest " + target + " | ok=" + ok + " cleaned=" + cleaned);
  }

  function testMkdir(fm, dirPath) {
    var existed = !!safe(function () { return fm.fileExistsAtPath_(dirPath); }, false);
    if (existed) {
      log("[JBProbe] mkdirTest " + dirPath + " | skipped (already exists)");
      return;
    }
    var ok = !!safe(function () {
      return fm.createDirectoryAtPath_withIntermediateDirectories_attributes_error_(dirPath, false, null, null);
    }, false);
    var cleaned = false;
    if (ok) {
      cleaned = !!safe(function () { return fm.removeItemAtPath_error_(dirPath, null); }, false);
    }
    log("[JBProbe] mkdirTest " + dirPath + " | ok=" + ok + " cleaned=" + cleaned);
  }

  var fm = safe(function () { return cls("NSFileManager").defaultManager(); }, null);
  if (!fm) {
    log("[JBProbe] ERROR: NSFileManager unavailable");
    return;
  }

  log("[JBProbe] " + VER + " starting SpringBoard filesystem check");

  var paths = [
    "/private/var",
    "/private/var/jb",
    "/private/var/jb/Library",
    "/private/var/jb/Library/Themes",
    "/private/var/jb/var/mobile",
    "/private/var/mobile",
    "/private/var/mobile/Media",
    "/private/var/mobile/Library"
  ];
  for (var i = 0; i < paths.length; i++) {
    checkPath(fm, paths[i]);
  }

  testMkdir(fm, "/private/var/jb");
  testWrite(fm, "/private/var/jb", ".zyn_jbprobe_test");
  testWrite(fm, "/private/var/jb/var/mobile", ".zyn_jbprobe_test");
  testWrite(fm, "/private/var/mobile/Media", ".zyn_jbprobe_test");
  testWrite(fm, "/private/var/mobile/Library", ".zyn_jbprobe_test");

  log("[JBProbe] done");
})();
