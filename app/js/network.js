/* Network status for the small indicator under the clock: Ethernet, Wi-Fi
   (with signal strength where the TV reports it) or offline. Uses
   tizen.systeminfo NETWORK / WIFI_NETWORK, falls back to navigator.onLine
   off the TV. cb receives { type: "ethernet" | "wifi" | "none", strength }. */
(function () {
    "use strict";

    function sys() { return typeof tizen !== "undefined" && tizen.systeminfo; }

    function read(cb) {
        if (!sys()) { cb({ type: navigator.onLine === false ? "none" : "ethernet", strength: 1 }); return; }
        try {
            tizen.systeminfo.getPropertyValue("NETWORK", function (n) {
                var nt = String(n.networkType || "").toUpperCase();
                if (nt === "ETHERNET") { cb({ type: "ethernet", strength: 1 }); return; }
                if (nt !== "WIFI") { cb({ type: "none", strength: 0 }); return; }
                try {
                    tizen.systeminfo.getPropertyValue("WIFI_NETWORK", function (w) {
                        cb({ type: "wifi", strength: typeof w.signalStrength === "number" ? w.signalStrength : 1 });
                    }, function () { cb({ type: "wifi", strength: 1 }); });
                } catch (e) { cb({ type: "wifi", strength: 1 }); }
            }, function () { cb({ type: "none", strength: 0 }); });
        } catch (e) { cb({ type: "none", strength: 0 }); }
    }

    // Report now, on every change, and every 30 s (Wi-Fi signal drifts silently).
    function watch(cb) {
        function go() { read(cb); }
        go();
        if (sys()) {
            try { tizen.systeminfo.addPropertyValueChangeListener("NETWORK", go); } catch (e) {}
        } else {
            window.addEventListener("online", go);
            window.addEventListener("offline", go);
        }
        setInterval(go, 30000);
    }

    window.Network = { read: read, watch: watch };
})();
