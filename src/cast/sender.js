(() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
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

  // src/utils/pageGeometry.ts
  var INK_WIDTH;
  var init_pageGeometry = __esm({
    "src/utils/pageGeometry.ts"() {
      INK_WIDTH = 1e3;
    }
  });

  // src/utils/ink.ts
  function inkPoint(event, bounds) {
    return __spreadProps(__spreadValues({
      x: clamp(
        (event.clientX - bounds.left) / bounds.width * INK_WIDTH,
        0,
        INK_WIDTH
      ),
      y: clamp(
        (event.clientY - bounds.top) / bounds.width * INK_WIDTH,
        0,
        bounds.height / bounds.width * INK_WIDTH
      )
    }, event.pointerType === "pen" && Number.isFinite(event.tiltX) ? { tiltX: clamp(event.tiltX, -90, 90), tiltY: Number.isFinite(event.tiltY) ? clamp(event.tiltY, -90, 90) : 0 } : {}), {
      pressure: event.pointerType === "pen" && Number.isFinite(event.pressure) && event.pressure > 0 ? clamp(event.pressure, 0.05, 1) : 0.5
    });
  }
  function nativeInkWidth(width, point, response = 1, floor = 0.3, tiltGain = 0.12, low = 0, high = 1, ceiling = 1, strokeAngle, shadingOnlyTilt = false) {
    var _a, _b;
    const tx = (_a = point.tiltX) != null ? _a : 0, ty = (_b = point.tiltY) != null ? _b : 0;
    let tiltFactor = 0;
    if (strokeAngle === void 0) {
      const tilt = Math.max(Math.abs(tx), Math.abs(ty));
      tiltFactor = tiltGain * tilt / 90;
    } else {
      const tiltDeg = Math.min(90, Math.hypot(tx, ty));
      const azimuth = Math.atan2(ty, tx);
      const cross = 0.35 + 0.65 * Math.abs(Math.sin(azimuth - strokeAngle));
      const effectiveTilt = shadingOnlyTilt ? Math.max(0, (tiltDeg - 44) / 46) * cross : (Math.max(0, (tiltDeg - 22) / 68) * 0.65 + tiltDeg / 90 * 0.35) * cross;
      tiltFactor = tiltGain * effectiveTilt;
    }
    const denom = Math.max(0.02, high - low);
    const p = clamp((point.pressure - low) / denom, 0, 1);
    return width * (1 + tiltFactor) * (floor + (Math.max(floor, ceiling) - floor) * Math.pow(p, response / 2));
  }
  function radius(stroke, point) {
    var _a;
    return ((_a = point.size) != null ? _a : nativeInkWidth(stroke.width, point)) / 2;
  }
  function drawStroke(ctx, stroke, fromIndex = 0, opaque = false) {
    const first = stroke.points[fromIndex];
    if (!first) return;
    ctx.save();
    ctx.fillStyle = stroke.color;
    ctx.strokeStyle = stroke.color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (stroke.coverTape) {
      ctx.lineWidth = stroke.width;
      ctx.lineCap = "square";
      if (stroke.points.length === 1) ctx.fillRect(first.x - stroke.width / 2, first.y - stroke.width / 2, stroke.width, stroke.width);
      else {
        ctx.beginPath();
        ctx.moveTo(first.x, first.y);
        for (let i = fromIndex + 1; i < stroke.points.length; i++) ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        ctx.stroke();
      }
    } else if (stroke.tool === "highlighter") {
      ctx.globalAlpha = opaque ? 1 : 0.28;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      if (stroke.points.length === 1) {
        ctx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let i = fromIndex + 1; i < stroke.points.length; i++) {
          const p = stroke.points[i];
          ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      for (let i = fromIndex; i < stroke.points.length; i++) {
        const p = stroke.points[i];
        const r = radius(stroke, p);
        ctx.moveTo(p.x + r, p.y);
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        const q = stroke.points[i - 1];
        if (!q) continue;
        const length = Math.hypot(p.x - q.x, p.y - q.y);
        if (!length) continue;
        const nx = -(p.y - q.y) / length, ny = (p.x - q.x) / length, qr = radius(stroke, q);
        ctx.moveTo(q.x + nx * qr, q.y + ny * qr);
        ctx.lineTo(q.x - nx * qr, q.y - ny * qr);
        ctx.lineTo(p.x - nx * r, p.y - ny * r);
        ctx.lineTo(p.x + nx * r, p.y + ny * r);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.restore();
  }
  var clamp;
  var init_ink = __esm({
    "src/utils/ink.ts"() {
      init_pageGeometry();
      clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    }
  });

  // src/features/cast/paperCast.ts
  function copyStroke(stroke) {
    const copy = __spreadProps(__spreadValues({}, stroke), { points: stroke.points.map((p) => __spreadValues({}, p)) });
    if (stroke.brush) copy.brush = __spreadValues({}, stroke.brush);
    return copy;
  }
  function copyPage(page) {
    return __spreadProps(__spreadValues({}, page), { strokes: page.strokes.map(copyStroke), live: page.live && copyStroke(page.live) });
  }
  function validIndex(index, length) {
    return Number.isSafeInteger(index) && index >= 0 && index <= length;
  }
  function applyInk(page, change) {
    var _a;
    switch (change.kind) {
      case "preview":
        if (page.live && page.live.id !== change.stroke.id) return false;
        page.live = copyStroke(change.stroke);
        return true;
      case "append":
        if (!page.live || page.live.id !== change.id || change.offset !== page.live.points.length) return false;
        for (const point of change.points) page.live.points.push(__spreadValues({}, point));
        return true;
      case "cancel":
        if (((_a = page.live) == null ? void 0 : _a.id) !== change.id) return false;
        page.live = null;
        return true;
      case "commit":
        if (page.live && page.live.id !== change.stroke.id) return false;
        if (page.strokes.some((s) => s.id === change.stroke.id)) return false;
        page.strokes.push(copyStroke(change.stroke));
        page.live = null;
        return true;
      case "edit":
        if (!validIndex(change.index, page.strokes.length) || !validIndex(change.remove, page.strokes.length - change.index)) return false;
        page.strokes = page.strokes.slice(0, change.index).concat(
          change.insert.map(copyStroke),
          page.strokes.slice(change.index + change.remove)
        );
        return true;
    }
  }
  var PaperCastSender;
  var init_paperCast = __esm({
    "src/features/cast/paperCast.ts"() {
      PaperCastSender = class {
        constructor(session) {
          __publicField(this, "sequence", 0);
          __publicField(this, "pageToken", 0);
          __publicField(this, "samples", null);
          __publicField(this, "page", null);
          __publicField(this, "session");
          this.session = session;
        }
        showPage(page) {
          if (!page.pageId || !Number.isFinite(page.aspectRatio) || page.aspectRatio <= 0)
            throw new Error("Invalid cast page");
          this.page = copyPage(page);
          this.samples = null;
          this.pageToken = this.sequence + 1;
          return this.snapshot();
        }
        snapshot() {
          if (!this.page) throw new Error("Select a cast page first");
          return this.frame(this.page.pageId, { kind: "snapshot", page: copyPage(this.page) });
        }
        /** Pass showPage().sequence as token, including when revisiting the same page.
         * The editor appends ordinary samples and replaces the array for snapped shapes.
         * Set replaced for any in-place rewrite of already emitted samples. */
        preview(token, stroke, replaced = false) {
          if (!this.page || token !== this.pageToken) return null;
          const live = this.page.live;
          let change = { kind: "preview", stroke };
          if (!replaced && (live == null ? void 0 : live.id) === stroke.id && this.samples === stroke.points && stroke.points.length >= live.points.length) {
            const offset = live.points.length;
            if (offset === stroke.points.length) return null;
            change = { kind: "append", id: stroke.id, offset, points: stroke.points.slice(offset) };
          }
          const frame = this.update(token, change);
          this.samples = stroke.points;
          return frame;
        }
        update(token, change) {
          if (!this.page || token !== this.pageToken) return null;
          if (!applyInk(this.page, change)) throw new Error("Ink change conflicts with sender state");
          this.samples = null;
          let payload;
          switch (change.kind) {
            case "preview":
            case "commit":
              payload = __spreadProps(__spreadValues({}, change), { stroke: copyStroke(change.stroke) });
              break;
            case "append":
              payload = __spreadProps(__spreadValues({}, change), { points: change.points.map((p) => __spreadValues({}, p)) });
              break;
            case "edit":
              payload = __spreadProps(__spreadValues({}, change), { insert: change.insert.map(copyStroke) });
              break;
            case "cancel":
              payload = __spreadValues({}, change);
              break;
          }
          return this.frame(this.page.pageId, payload);
        }
        frame(pageId, change) {
          return { version: 1, session: this.session, sequence: ++this.sequence, pageId, change };
        }
      };
    }
  });

  // src/features/cast/portable/transport.ts
  function randomToken() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  function localCastFrames(key) {
    return (writer, mode, body) => __async(null, null, function* () {
      return (yield fetch(api, {
        method: "POST",
        cache: "no-store",
        keepalive: mode === "clear",
        body,
        headers: { "X-Cast-Key": key, "X-Cast-Writer": writer, "X-Cast-Mode": mode }
      })).status;
    });
  }
  function startTransport(key, status, post = localCastFrames(key)) {
    const writer = randomToken();
    const sender = new PaperCastSender(writer);
    let pending = [];
    let inFlight = false;
    let active = true;
    let hasPage = false;
    let needsSnapshot = false;
    let lastSnapshot = 0;
    let retryAt = 0;
    const send = (mode, frames) => post(writer, mode, JSON.stringify(frames));
    function flush() {
      return __async(this, null, function* () {
        var _a, _b;
        if (!active || inFlight || !hasPage || Date.now() < retryAt) return;
        const fresh = needsSnapshot || pending.length > 64 || Date.now() - lastSnapshot >= 3600;
        let batch = fresh ? [sender.snapshot()] : pending;
        needsSnapshot = false;
        pending = [];
        for (let i = batch.length - 1; i >= 0; i--) {
          if (((_a = batch[i]) == null ? void 0 : _a.change.kind) === "snapshot") {
            batch = batch.slice(i);
            break;
          }
        }
        if (!batch.length) return;
        const snapshot = ((_b = batch[0]) == null ? void 0 : _b.change.kind) === "snapshot";
        inFlight = true;
        try {
          const response = yield send(snapshot ? "snapshot" : "delta", batch);
          if (response !== 204) {
            needsSnapshot = true;
            retryAt = Date.now() + (response === 403 ? 5e3 : 300);
            if (active) status(response === 409 ? "\u8FDE\u63A5\u91CD\u8BD5\u4E2D\u3002\u5982\u6709\u53E6\u4E00\u53F0\u8BBE\u5907\u6B63\u5728\u6295\u5C4F\uFF0C\u8BF7\u5148\u7ED3\u675F\u3002" : "\u914D\u5BF9\u5931\u6548\u6216\u9875\u9762\u8FC7\u5927\uFF0C\u8BF7\u68C0\u67E5\u8FDE\u63A5\u3002");
            return;
          }
          if (snapshot) lastSnapshot = Date.now();
          if (active) status("\u6295\u5C4F\u5DF2\u8FDE\u63A5");
        } catch (e) {
          needsSnapshot = true;
          retryAt = Date.now() + 1e3;
          if (active) status("\u8FDE\u63A5\u4E2D\u65AD\uFF0C\u6B63\u5728\u91CD\u8BD5\u2026");
        } finally {
          inFlight = false;
          if (!active) void send("clear", []).catch(() => {
          });
        }
      });
    }
    const timer = setInterval(() => {
      void flush();
    }, 100);
    return {
      sender,
      queue(frame) {
        if (!active || !frame) return;
        hasPage = true;
        pending.push(frame);
        if (pending.length > 64) {
          pending = [];
          needsSnapshot = true;
        }
      },
      stop() {
        active = false;
        clearInterval(timer);
        if (!inFlight && hasPage) void send("clear", []).catch(() => {
        });
      }
    };
  }
  var pairingKey, api;
  var init_transport = __esm({
    "src/features/cast/portable/transport.ts"() {
      init_paperCast();
      pairingKey = "huoyeben-portable-cast";
      api = "/cast/api/ink";
    }
  });

  // src/features/cast/portable/senderPage.ts
  var require_senderPage = __commonJS({
    "src/features/cast/portable/senderPage.ts"(exports) {
      init_ink();
      init_transport();
      var element = (id) => document.getElementById(id);
      var code = element("code");
      var status = element("status");
      var pair = element("pairing");
      var drawing = element("drawing");
      var pad = element("pad");
      var ctx = pad.getContext("2d");
      void fetch("/cast/api/variant").then((response) => {
        element("notebook").hidden = !response.ok;
      }).catch(() => {
      });
      var aspectRatio = 210 / 297;
      var pageId = "scratchpad";
      pad.width = 1e3;
      pad.height = Math.round(1e3 / aspectRatio);
      var strokes = [];
      var live;
      var pointer;
      var cast;
      var token = 0;
      function render() {
        ctx.clearRect(0, 0, pad.width, pad.height);
        for (const stroke of strokes) drawStroke(ctx, stroke);
        if (live) drawStroke(ctx, live);
      }
      var pairing = false;
      function key() {
        return __async(this, null, function* () {
          if (pairing) return "";
          const value = code.value.trim();
          if (!/^\d{8}$/.test(value)) {
            status.textContent = "\u8BF7\u8F93\u5165\u7535\u8111\u4E0A\u663E\u793A\u7684 8 \u4F4D\u914D\u5BF9\u7801";
            code.focus();
            return "";
          }
          pairing = true;
          try {
            const response = yield fetch("/cast/api/pair", { method: "POST", headers: { "X-Cast-Key": value } });
            if (response.ok) return value;
            status.textContent = "\u914D\u5BF9\u7801\u65E0\u6548\u6216\u5C1D\u8BD5\u6B21\u6570\u8FC7\u591A\uFF0C\u8BF7\u6838\u5BF9\u540E\u91CD\u8BD5";
          } catch (e) {
            status.textContent = "\u65E0\u6CD5\u8FDE\u63A5\u7535\u8111\uFF0C\u8BF7\u68C0\u67E5\u5C40\u57DF\u7F51\u8FDE\u63A5";
          } finally {
            pairing = false;
          }
          return "";
        });
      }
      if (/^#\d{8}$/.test(location.hash)) {
        code.value = location.hash.slice(1);
        history.replaceState(null, "", location.pathname);
      }
      element("notebook").onclick = () => __async(null, null, function* () {
        const value = yield key();
        if (!value) return;
        try {
          sessionStorage.setItem(pairingKey, value);
        } catch (e) {
          status.textContent = "\u8BF7\u5141\u8BB8\u6D4F\u89C8\u5668\u4FDD\u5B58\u4F1A\u8BDD\u540E\u91CD\u8BD5";
          return;
        }
        location.assign("/");
      });
      element("board").onclick = () => __async(null, null, function* () {
        const value = yield key();
        if (!value) return;
        strokes = [];
        status.textContent = "\u6B63\u5728\u8FDE\u63A5\u2026";
        pair.hidden = true;
        drawing.hidden = false;
        cast = startTransport(value, (message) => {
          status.textContent = message;
        });
        const frame = cast.sender.showPage({ pageId, aspectRatio, backdrop: null, strokes, live: null });
        token = frame.sequence;
        cast.queue(frame);
        render();
      });
      function stop() {
        cast == null ? void 0 : cast.stop();
        cast = void 0;
        live = void 0;
        pointer = void 0;
        pair.hidden = false;
        drawing.hidden = true;
        status.textContent = "\u5DF2\u7ED3\u675F\u767D\u677F\u6295\u5C4F";
      }
      element("stop").onclick = stop;
      window.addEventListener("pagehide", stop);
      element("undo").onclick = () => {
        if (!cast || live || !strokes.length) return;
        cast.queue(cast.sender.update(token, { kind: "edit", index: strokes.length - 1, remove: 1, insert: [] }));
        strokes.pop();
        render();
      };
      element("clear").onclick = () => {
        if (!cast || live || !strokes.length) return;
        cast.queue(cast.sender.update(token, { kind: "edit", index: 0, remove: strokes.length, insert: [] }));
        strokes = [];
        render();
      };
      pad.onpointerdown = (event) => {
        if (!cast || live || event.button !== 0) return;
        pad.setPointerCapture(event.pointerId);
        pointer = event.pointerId;
        live = { id: randomToken(), tool: "pen", color: "#182a42", width: 3.5, points: [inkPoint(event, pad.getBoundingClientRect())] };
        cast.queue(cast.sender.preview(token, live));
        render();
      };
      pad.onpointermove = (event) => {
        if (!cast || !live || pointer !== event.pointerId || live.points.length >= 12e3) return;
        live.points.push(inkPoint(event, pad.getBoundingClientRect()));
        cast.queue(cast.sender.preview(token, live));
        render();
      };
      pad.onpointerup = (event) => {
        if (!cast || !live || pointer !== event.pointerId) return;
        if (live.points.length < 12e3) live.points.push(inkPoint(event, pad.getBoundingClientRect()));
        cast.queue(cast.sender.update(token, { kind: "commit", stroke: live }));
        strokes.push(live);
        live = void 0;
        pointer = void 0;
        render();
      };
      pad.onpointercancel = pad.onlostpointercapture = (event) => {
        if (!cast || !live || pointer !== event.pointerId) return;
        cast.queue(cast.sender.update(token, { kind: "cancel", id: live.id }));
        live = void 0;
        pointer = void 0;
        render();
      };
    }
  });
  require_senderPage();
})();
