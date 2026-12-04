/* External inputs via tizen.systeminfo VIDEOSOURCE + tizen.tvwindow.
   Same API path arn0-tv uses; needs the tv.window privilege. All of it is
   wrapped so the launcher still runs where the APIs are absent (desktop/mock).

   Beyond plain HDMI switching this also: reports the live-TV tuner, reads a
   connected device's name where the API exposes one (for auto-labelling), and
   reports input changes live so the launcher can jump to a device that was
   switched on. The last two depend on the TV's CEC support, so they are best-effort. */
(function () {
    "use strict";

    var watchTimer = null, listenerId = null;

    function hasApi() {
        return typeof tizen !== "undefined" && tizen.systeminfo && tizen.tvwindow;
    }

    function deviceName(s) {
        return s.connectedDeviceName || s.deviceName || s.label || s.name || "";
    }

    // cb receives [{ type, number, connected, device, raw }], TV + HDMI, sorted.
    // raw is the native VIDEOSOURCE entry: newer firmware can reject a
    // hand-built { type, number } in tvwindow.setSource, so we pass it back as is.
    function list(cb) {
        if (!hasApi()) { cb([]); return; }
        try {
            tizen.systeminfo.getPropertyValue("VIDEOSOURCE", function (info) {
                var out = [], seen = {};
                function add(arr, connected) {
                    (arr || []).forEach(function (s) {
                        var type = String(s.type || "").toUpperCase();
                        if (type !== "HDMI" && type !== "TV") return;
                        var key = type + (s.number || 0);
                        if (seen[key]) return;
                        seen[key] = true;
                        // Some firmware lists a live input under "disconnected"
                        // and only flags it with signal: true.
                        out.push({ type: type, number: s.number || 0, connected: connected || s.signal === true,
                                   device: deviceName(s), raw: s });
                    });
                }
                add(info.connected, true);
                add(info.disconnected, false);
                out.sort(function (a, b) {
                    if (a.type !== b.type) return a.type === "TV" ? -1 : 1;   // TV first
                    return a.number - b.number;
                });
                cb(out);
            }, function () { cb([]); });
        } catch (e) { cb([]); }
    }

    // Switch the MAIN window to a source and show it full screen. The video
    // plane sits *behind* the page, so the caller must also make the page
    // transparent (body.tv) or nothing is visible.
    function open(src, ok, err) {
        if (!hasApi()) { err(); return; }
        try {
            tizen.tvwindow.setSource(src.raw || { type: src.type, number: src.number }, function () {
                try {
                    tizen.tvwindow.show(function () { ok(); },
                        function () { err(); }, ["0px", "0px", "1920px", "1080px"], "MAIN");
                } catch (e2) { err(); }
            }, function () { err(); }, "MAIN");
        } catch (e) { err(); }
    }

    function hide() {
        if (!hasApi()) return;
        try { tizen.tvwindow.hide(function () {}, function () {}, "MAIN"); } catch (e) {}
    }

    // The source the TV's MAIN window is on right now, as "HDMI1"/"TV0", or "".
    function current() {
        if (!hasApi()) return "";
        try {
            var c = tizen.tvwindow.getSource("MAIN");
            return c && c.type ? String(c.type).toUpperCase() + (c.number || 0) : "";
        } catch (e) { return ""; }
    }

    // Call cb(list) whenever the inputs may have changed: on the TV's
    // VIDEOSOURCE change event and, because some firmware never fires it for
    // cable or CEC power changes, on a short poll as well.
    function subscribe(cb) {
        clearInterval(watchTimer); watchTimer = null;
        if (!hasApi()) return;
        function refresh() { list(cb); }
        if (listenerId === null) {
            try { listenerId = tizen.systeminfo.addPropertyValueChangeListener("VIDEOSOURCE", refresh); } catch (e) { listenerId = -1; }
        }
        watchTimer = setInterval(refresh, 4000);
    }

    window.Sources = { available: hasApi, list: list, open: open, hide: hide, current: current, subscribe: subscribe };
})();
