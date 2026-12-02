(function () {
    var __defProp = Object.defineProperty;
    var __defProps = Object.defineProperties;
    var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
    var __getOwnPropSymbols = Object.getOwnPropertySymbols;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __propIsEnum = Object.prototype.propertyIsEnumerable;
    var __defNormalProp = function (obj, key2, value) { return key2 in obj ? __defProp(obj, key2, { enumerable: true, configurable: true, writable: true, value: value }) : obj[key2] = value; };
    var __spreadValues = function (a, b) {
        for (var prop in b || (b = {}))
            if (__hasOwnProp.call(b, prop))
                __defNormalProp(a, prop, b[prop]);
        if (__getOwnPropSymbols)
            for (var _i = 0, _c = __getOwnPropSymbols(b); _i < _c.length; _i++) {
                var prop = _c[_i];
                if (__propIsEnum.call(b, prop))
                    __defNormalProp(a, prop, b[prop]);
            }
        return a;
    };
    var __spreadProps = function (a, b) { return __defProps(a, __getOwnPropDescs(b)); };
    var __publicField = function (obj, key2, value) { return __defNormalProp(obj, typeof key2 !== "symbol" ? key2 + "" : key2, value); };
    // src/features/cast/paperCast.ts
    function copyStroke(stroke) {
        var copy = __spreadProps(__spreadValues({}, stroke), { points: stroke.points.map(function (p) { return __spreadValues({}, p); }) });
        if (stroke.brush)
            copy.brush = __spreadValues({}, stroke.brush);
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
                if (page.live && page.live.id !== change.stroke.id)
                    return false;
                page.live = copyStroke(change.stroke);
                return true;
            case "append":
                if (!page.live || page.live.id !== change.id || change.offset !== page.live.points.length)
                    return false;
                for (var _i = 0, _c = change.points; _i < _c.length; _i++) {
                    var point = _c[_i];
                    page.live.points.push(__spreadValues({}, point));
                }
                return true;
            case "cancel":
                if (((_a = page.live) == null ? void 0 : _a.id) !== change.id)
                    return false;
                page.live = null;
                return true;
            case "commit":
                if (page.live && page.live.id !== change.stroke.id)
                    return false;
                if (page.strokes.some(function (s) { return s.id === change.stroke.id; }))
                    return false;
                page.strokes.push(copyStroke(change.stroke));
                page.live = null;
                return true;
            case "edit":
                if (!validIndex(change.index, page.strokes.length) || !validIndex(change.remove, page.strokes.length - change.index))
                    return false;
                page.strokes = page.strokes.slice(0, change.index).concat(change.insert.map(copyStroke), page.strokes.slice(change.index + change.remove));
                return true;
        }
    }
    var PaperCastReceiver = /** @class */ (function () {
        function PaperCastReceiver(session) {
            __publicField(this, "current", null);
            __publicField(this, "sequence", 0);
            __publicField(this, "highestSeen", 0);
            __publicField(this, "needsSnapshot", true);
            __publicField(this, "session");
            this.session = session;
        }
        Object.defineProperty(PaperCastReceiver.prototype, "page", {
            get: function () {
                return this.current;
            },
            enumerable: false,
            configurable: true
        });
        PaperCastReceiver.prototype.receive = function (frame) {
            if (frame.version !== 1 || frame.session !== this.session || !Number.isSafeInteger(frame.sequence) || frame.sequence <= this.sequence)
                return "ignored";
            this.highestSeen = Math.max(this.highestSeen, frame.sequence);
            var change = frame.change;
            if (change.kind === "snapshot") {
                if (frame.sequence < this.highestSeen)
                    return "request-snapshot";
                var page = change.page;
                if (page.pageId !== frame.pageId || !page.pageId || !Number.isFinite(page.aspectRatio) || page.aspectRatio <= 0) {
                    this.needsSnapshot = true;
                    return "request-snapshot";
                }
                this.current = copyPage(page);
                this.needsSnapshot = false;
            }
            else if (this.needsSnapshot || !this.current || frame.pageId !== this.current.pageId || frame.sequence !== this.sequence + 1 || !applyInk(this.current, change)) {
                this.needsSnapshot = true;
                return "request-snapshot";
            }
            this.sequence = frame.sequence;
            return "applied";
        };
        return PaperCastReceiver;
    }());
    // src/utils/ink.ts
    var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
    function nativeInkWidth(width, point, response, floor, tiltGain, low, high, ceiling, strokeAngle, shadingOnlyTilt) {
        if (response === void 0) { response = 1; }
        if (floor === void 0) { floor = 0.3; }
        if (tiltGain === void 0) { tiltGain = 0.12; }
        if (low === void 0) { low = 0; }
        if (high === void 0) { high = 1; }
        if (ceiling === void 0) { ceiling = 1; }
        if (shadingOnlyTilt === void 0) { shadingOnlyTilt = false; }
        var _a, _b;
        var tx = (_a = point.tiltX) != null ? _a : 0, ty = (_b = point.tiltY) != null ? _b : 0;
        var tiltFactor = 0;
        if (strokeAngle === void 0) {
            var tilt = Math.max(Math.abs(tx), Math.abs(ty));
            tiltFactor = tiltGain * tilt / 90;
        }
        else {
            var tiltDeg = Math.min(90, Math.hypot(tx, ty));
            var azimuth = Math.atan2(ty, tx);
            var cross = 0.35 + 0.65 * Math.abs(Math.sin(azimuth - strokeAngle));
            var effectiveTilt = shadingOnlyTilt ? Math.max(0, (tiltDeg - 44) / 46) * cross : (Math.max(0, (tiltDeg - 22) / 68) * 0.65 + tiltDeg / 90 * 0.35) * cross;
            tiltFactor = tiltGain * effectiveTilt;
        }
        var denom = Math.max(0.02, high - low);
        var p = clamp((point.pressure - low) / denom, 0, 1);
        return width * (1 + tiltFactor) * (floor + (Math.max(floor, ceiling) - floor) * Math.pow(p, response / 2));
    }
    function radius(stroke, point) {
        var _a;
        return ((_a = point.size) != null ? _a : nativeInkWidth(stroke.width, point)) / 2;
    }
    function drawStroke(ctx2, stroke, fromIndex, opaque) {
        if (fromIndex === void 0) { fromIndex = 0; }
        if (opaque === void 0) { opaque = false; }
        var first = stroke.points[fromIndex];
        if (!first)
            return;
        ctx2.save();
        ctx2.fillStyle = stroke.color;
        ctx2.strokeStyle = stroke.color;
        ctx2.lineCap = "round";
        ctx2.lineJoin = "round";
        if (stroke.coverTape) {
            ctx2.lineWidth = stroke.width;
            ctx2.lineCap = "square";
            if (stroke.points.length === 1)
                ctx2.fillRect(first.x - stroke.width / 2, first.y - stroke.width / 2, stroke.width, stroke.width);
            else {
                ctx2.beginPath();
                ctx2.moveTo(first.x, first.y);
                for (var i = fromIndex + 1; i < stroke.points.length; i++)
                    ctx2.lineTo(stroke.points[i].x, stroke.points[i].y);
                ctx2.stroke();
            }
        }
        else if (stroke.tool === "highlighter") {
            ctx2.globalAlpha = opaque ? 1 : 0.28;
            ctx2.lineWidth = stroke.width;
            ctx2.beginPath();
            ctx2.moveTo(first.x, first.y);
            if (stroke.points.length === 1) {
                ctx2.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2);
                ctx2.fill();
            }
            else {
                for (var i = fromIndex + 1; i < stroke.points.length; i++) {
                    var p = stroke.points[i];
                    ctx2.lineTo(p.x, p.y);
                }
                ctx2.stroke();
            }
        }
        else {
            ctx2.beginPath();
            for (var i = fromIndex; i < stroke.points.length; i++) {
                var p = stroke.points[i];
                var r = radius(stroke, p);
                ctx2.moveTo(p.x + r, p.y);
                ctx2.arc(p.x, p.y, r, 0, Math.PI * 2);
                var q = stroke.points[i - 1];
                if (!q)
                    continue;
                var length = Math.hypot(p.x - q.x, p.y - q.y);
                if (!length)
                    continue;
                var nx = -(p.y - q.y) / length, ny = (p.x - q.x) / length, qr = radius(stroke, q);
                ctx2.moveTo(q.x + nx * qr, q.y + ny * qr);
                ctx2.lineTo(q.x - nx * qr, q.y - ny * qr);
                ctx2.lineTo(p.x - nx * r, p.y - ny * r);
                ctx2.lineTo(p.x + nx * r, p.y + ny * r);
                ctx2.closePath();
            }
            ctx2.fill();
        }
        ctx2.restore();
    }
    // src/features/cast/portable/receiverPage.ts
    var key = location.hash.slice(1);
    var status = document.getElementById("status");
    var screen = document.getElementById("screen");
    var paper = document.getElementById("paper");
    var fullscreen = document.getElementById("fullscreen");
    var ctx = paper.getContext("2d");
    var cursor = 0;
    var source = "";
    var receiver = null;
    var image = null;
    var backdrop = null;
    var scheduled = 0;
    function render() {
        scheduled = 0;
        var page = receiver && receiver.page;
        paper.hidden = !page;
        if (!page || !ctx)
            return;
        var bounds = screen.getBoundingClientRect();
        var width = Math.max(1, Math.min(bounds.width, bounds.height * page.aspectRatio));
        var height = width / page.aspectRatio;
        var density = Math.min(2, window.devicePixelRatio || 1);
        var pixelW = Math.max(1, Math.round(width * density));
        var pixelH = Math.max(1, Math.round(height * density));
        if (paper.width !== pixelW || paper.height !== pixelH) {
            paper.width = pixelW;
            paper.height = pixelH;
            paper.style.width = width + "px";
            paper.style.height = height + "px";
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, paper.width, paper.height);
        if (backdrop !== page.backdrop) {
            backdrop = page.backdrop;
            image = null;
            if (backdrop && /^data:image\/(jpeg|png|webp);base64,/.test(backdrop)) {
                image = new Image();
                image.onload = enqueueRender;
                image.src = backdrop;
            }
        }
        if (image && image.complete && image.naturalWidth)
            ctx.drawImage(image, 0, 0, paper.width, paper.height);
        ctx.setTransform(paper.width / 1e3, 0, 0, paper.height * page.aspectRatio / 1e3, 0, 0);
        for (var _i = 0, _c = page.strokes; _i < _c.length; _i++) {
            var stroke = _c[_i];
            drawStroke(ctx, stroke);
        }
        if (page.live)
            drawStroke(ctx, page.live);
    }
    function enqueueRender() {
        if (!scheduled)
            scheduled = requestAnimationFrame(render);
    }
    function pull() {
        var request = new XMLHttpRequest();
        request.open("GET", "/cast/api/ink?" + cursor);
        request.setRequestHeader("X-Cast-Key", key);
        request.timeout = 3500;
        request.onloadend = function () {
            var next = 130;
            if (request.status === 200) {
                try {
                    var packet = JSON.parse(request.responseText);
                    var reset = false;
                    if (packet.idle) {
                        receiver = null;
                        source = "";
                        enqueueRender();
                    }
                    for (var _i = 0, _c = packet.batches; _i < _c.length; _i++) {
                        var batch = _c[_i];
                        for (var _d = 0, batch_1 = batch; _d < batch_1.length; _d++) {
                            var frame = batch_1[_d];
                            if (source !== frame.session || !receiver) {
                                source = frame.session;
                                receiver = new PaperCastReceiver(source);
                            }
                            var outcome = receiver.receive(frame);
                            if (outcome === "applied")
                                enqueueRender();
                            if (outcome === "request-snapshot")
                                reset = true;
                        }
                    }
                    cursor = reset ? 0 : packet.cursor;
                    status.textContent = !packet.idle && receiver && receiver.page ? "\u5DF2\u8FDE\u63A5" : "\u7B49\u5F85\u624B\u673A\u6216\u5E73\u677F\u914D\u5BF9\u2026";
                }
                catch (e) {
                    cursor = 0;
                    next = 500;
                }
            }
            else {
                status.textContent = request.status === 403 ? "\u8BF7\u4ECE\u7535\u8111\u6295\u5C4F\u7A0B\u5E8F\u91CD\u65B0\u6253\u5F00\u63A5\u6536\u9875\u9762" : "\u63A5\u6536\u5668\u6682\u65F6\u79BB\u7EBF\uFF0C\u6B63\u5728\u91CD\u8FDE\u2026";
                receiver = null;
                cursor = 0;
                enqueueRender();
                next = 1e3;
            }
            window.setTimeout(pull, next);
        };
        request.send();
    }
    window.addEventListener("resize", enqueueRender);
    fullscreen.onclick = function () {
        var _a, _b;
        var root = document.documentElement;
        if (root.requestFullscreen)
            void ((_a = root.requestFullscreen()) == null ? void 0 : _a.catch(function () {
            }));
        else
            (_b = root.webkitRequestFullscreen) == null ? void 0 : _b.call(root);
    };
    if (/^[a-f0-9]{32}$/.test(key))
        pull();
    else
        status.textContent = "\u8BF7\u4ECE\u7535\u8111\u6295\u5C4F\u7A0B\u5E8F\u6253\u5F00\u63A5\u6536\u9875\u9762";
})();
