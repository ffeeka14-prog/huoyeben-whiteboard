(() => {
  var __async = (__this, __arguments, generator) => {
    return new Promise((resolve, reject) => {
      var fulfilled = (value) => {
        try {
          step(generator.next(value));
        } catch (e) {
          reject(e);
        }
      };
      var rejected = (value) => {
        try {
          step(generator.throw(value));
        } catch (e) {
          reject(e);
        }
      };
      var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
      step((generator = generator.apply(__this, __arguments)).next());
    });
  };

  // src/features/cast/portable/transport.ts
  var api = "/cast/api/ink";
  function localCastFrames(key2) {
    return (writer, mode, body) => __async(null, null, function* () {
      return (yield fetch(api, {
        method: "POST",
        cache: "no-store",
        keepalive: mode === "clear",
        body,
        headers: { "X-Cast-Key": key2, "X-Cast-Writer": writer, "X-Cast-Mode": mode }
      })).status;
    });
  }

  // src/features/cast/portable/bridgePage.ts
  var parameters = new URLSearchParams(location.hash.slice(1));
  var _a;
  var origin = (_a = parameters.get("origin")) != null ? _a : "";
  var _a2;
  var key = (_a2 = parameters.get("code")) != null ? _a2 : "";
  var _a3;
  var ticket = (_a3 = parameters.get("ticket")) != null ? _a3 : "";
  var parent = window.opener;
  var status = document.getElementById("bridge-status");
  history.replaceState(null, "", location.pathname);
  document.getElementById("bridge-close").onclick = () => window.close();
  function pair() {
    return __async(this, null, function* () {
      if (!parent || !/^\d{8}$/.test(key) || !/^[a-f0-9]{32}$/.test(ticket) || !/^https?:\/\//.test(origin)) {
        status.textContent = "\u8BF7\u5728\u6D3B\u9875\u672C\u7684\u8FDC\u7A0B\u767D\u677F\u8BBE\u7F6E\u4E2D\u6253\u5F00\u6B64\u9875\u9762\u3002";
        return;
      }
      const send = localCastFrames(key);
      try {
        const response = yield fetch("/cast/api/pair", { method: "POST", headers: { "X-Cast-Key": key } });
        if (!response.ok) throw new Error("\u914D\u5BF9\u7801\u65E0\u6548\u6216\u5DF2\u8FC7\u671F");
        window.addEventListener("message", (event) => __async(null, null, function* () {
          var _a4;
          if (event.source !== parent || event.origin !== origin || ((_a4 = event.data) == null ? void 0 : _a4.ticket) !== ticket) return;
          const { request, writer, mode, body } = event.data;
          if (!Number.isSafeInteger(request) || typeof writer !== "string" || !/^[a-f0-9]{32}$/.test(writer) || !["snapshot", "delta", "clear"].includes(mode) || typeof body !== "string" || body.length > 16 * 1024 * 1024) return;
          let result = 503;
          try {
            result = yield send(writer, mode, body);
          } catch (e) {
          }
          parent.postMessage({ ticket, request, result }, origin);
        }));
        status.textContent = "\u5DF2\u914D\u5BF9\u3002\u8BF7\u56DE\u5230\u6D3B\u9875\u672C\u6253\u5F00\u7EB8\u5F20\uFF0C\u5E76\u4FDD\u7559\u6B64\u8FDE\u63A5\u9875\u3002";
        parent.postMessage({ ticket, ready: true }, origin);
      } catch (reason) {
        status.textContent = reason instanceof Error ? reason.message : "\u8FDE\u63A5\u5931\u8D25";
        parent.postMessage({ ticket, ready: false }, origin);
      }
    });
  }
  void pair();
})();
