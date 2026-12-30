/*
Grid Toolkit 2.0 (Grid Transition Generator) - Adobe After Effects 2019 (16.1.x)
Native ExtendScript / ScriptUI. No third-party plugins. ASCII only, ES3 only.

Install as a dockable panel: <AE>/Support Files/Scripts/ScriptUI Panels/
Or run once with File > Scripts > Run Script File.

Everything is generated STATIC. Animation happens only when you keyframe a
controller slider or switch on "Auto Animate".

Note for editing: ExtendScript evaluates un-parenthesised nested ternaries
wrongly, so always wrap them in parentheses (also inside expression strings).
*/

(function gridToolkit(thisObj) {
    var SCRIPT_NAME = "Grid Toolkit";
    var TAG = "GGT";
    var FOLDER_NAME = "GRID_GENERATED";

    var ORDER_NAMES = [
        "Reading Order", "Reverse Reading Order", "Columns", "Reverse Columns", "Snake", "Diagonal",
        "Spiral In", "Spiral Out", "Center Out", "Edges In", "Random",
        "Left to Right", "Right to Left", "Top to Bottom", "Bottom to Top",
        "Four Corners In", "Four Corners Out", "Horizontal Center Out", "Horizontal Center In",
        "Vertical Center Out", "Vertical Center In", "Diamond Out", "Diamond In", "Circular Out", "Circular In",
        "X Pattern", "Cross Pattern", "Checkerboard", "Alternate Checkerboard", "Expanding Square",
        "Contracting Square", "Random Scatter", "Random Clusters", "Alternating Rows", "Alternating Columns",
        "Burst From Center", "Burst From Corners", "Reverse Burst", "Chaotic Random"
    ];
    var LINE_PATTERNS = [
        "Sequential Draw", "Reverse Sequential Draw", "Center Out", "Edges In", "Random Line Draw",
        "Horizontal Sweep", "Vertical Sweep", "Alternating Lines", "Every Other Line", "Cross Pattern",
        "Burst From Center", "Burst From Corners", "Chaotic Draw", "Simultaneous Draw", "Randomized Stagger",
        "Left to Right", "Right to Left", "Top to Bottom", "Bottom to Top", "Diagonal Sweep"
    ];
    var LINE_STYLES = [
        "Draw On", "Draw Off", "Draw On + Off", "Retract", "Expand", "Pulse", "Flicker", "Flash", "Glitch",
        "Oscillate", "Repeated Draw", "Reverse Draw", "Ping Pong", "Rapid Reveal"
    ];
    var EASINGS = ["Linear", "Ease In", "Ease Out", "Ease In/Out", "Sharp", "Overshoot", "Stepped"];
    var DIRECTIONS = ["Pattern default", "Forward (L>R, T>B)", "Reverse", "From line center", "From both ends", "Alternate"];
    var CELL_ANIMS = [
        "Static (no rig)", "Opacity Reveal", "Scale Up", "Scale Down", "Pop In", "Pop Out", "Fade + Scale",
        "Slide From Left", "Slide From Right", "Slide From Top", "Slide From Bottom", "Random Direction Slide",
        "Rotation Reveal", "Flip-Like Reveal", "Glitch Pop", "Rapid Flash", "Staggered Flash", "Hard Cut Reveal"
    ];
    var FILL_MODES = ["White Fill", "Black Fill", "Alternating White/Black", "Outline Only"];

    /* ------------------------------------------------------------------ utilities */

    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function safeName(s) { return String(s).replace(/[\\\/:*?"<>|]/g, "_").substring(0, 60); }
    function hashRand(seed, n) {
        var v = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
        return v - Math.floor(v);
    }
    function num(field, label, lo, hi, whole) {
        var s = String(field.text).replace(/^\s+|\s+$/g, "");
        var n = Number(s);
        if (s === "" || isNaN(n) || n < lo || n > hi || (whole && n !== Math.floor(n))) {
            throw new Error(label + " must be " + (whole ? "a whole number" : "a number") + " from " + lo + " to " + hi + ".");
        }
        return n;
    }
    function parseHex(s) {
        var h = String(s).replace(/[#\s]/g, "");
        if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error("Stroke color must be a 6-digit hex value such as FFFFFF.");
        return [parseInt(h.substring(0, 2), 16) / 255, parseInt(h.substring(2, 4), 16) / 255, parseInt(h.substring(4, 6), 16) / 255];
    }
    function q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }
    function hashRank(index, total, seed, salt) {
        var k = 0, m = hashRand(seed, index + salt), j, o;
        for (j = 0; j < total; j++) {
            o = hashRand(seed, j + salt);
            if (o < m) k++;
        }
        return k / Math.max(1, total - 1);
    }
    function evalEase(x, m, n) {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        if (m === 2) return x * x * x;
        if (m === 3) return 1 - Math.pow(1 - x, 3);
        if (m === 4) return (x < 0.5) ? (4 * x * x * x) : (1 - Math.pow(2 - 2 * x, 3) / 2);
        if (m === 5) return 1 - Math.pow(2, -10 * x);
        if (m === 6) return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
        if (m === 7) return Math.floor(x * n) / n;
        return x;
    }
    // Shared by both buildCells() and the live preview so cell positions match 1:1.
    function cellGeometry(s, compW, compH) {
        var cw = (s.gridW - (s.cols - 1) * s.gap) / s.cols;
        var ch = (s.gridH - (s.rows - 1) * s.gap) / s.rows;
        var x0 = compW / 2 + s.offX - s.gridW / 2;
        var y0 = compH / 2 + s.offY - s.gridH / 2;
        return { cw: cw, ch: ch, x0: x0, y0: y0 };
    }

    /* ------------------------------------------------------------------ cell reveal orders */

    function spiralMatrix(rows, cols) {
        var m = [], r, c, rank = 0, top = 0, left = 0, bottom = rows - 1, right = cols - 1;
        for (r = 0; r < rows; r++) m[r] = [];
        while (top <= bottom && left <= right) {
            for (c = left; c <= right; c++) m[top][c] = rank++;
            top++;
            for (r = top; r <= bottom; r++) m[r][right] = rank++;
            right--;
            if (top <= bottom) {
                for (c = right; c >= left; c--) m[bottom][c] = rank++;
                bottom--;
            }
            if (left <= right) {
                for (r = bottom; r >= top; r--) m[r][left] = rank++;
                left++;
            }
        }
        return m;
    }

    // Returns [{r, c, rank}] plus .count (number of reveal steps).
    // wave = true: cells sharing the primary key reveal together.
    function makeOrder(rows, cols, orderName, seed, wave) {
        var cells = [], r, c, i;
        var spiral = spiralMatrix(rows, cols);
        var total = rows * cols;
        // Same LCG as the original script, written with % so ExtendScript's >>> is not needed.
        var state = (seed % 4294967296) || 1;

        for (r = 0; r < rows; r++) {
            for (c = 0; c < cols; c++) {
                i = r * cols + c;
                state = (1664525 * state + 1013904223) % 4294967296;
                var X = 2 * c - (cols - 1), Y = 2 * r - (rows - 1);
                var ax = Math.abs(X), ay = Math.abs(Y);
                var angle = Math.atan2(X, -Y);
                if (angle < 0) angle += Math.PI * 2;
                var ex = Math.min(c, cols - 1 - c), ey = Math.min(r, rows - 1 - r);
                var quad = (Y <= 0) ? (X <= 0 ? 0 : 1) : (X > 0 ? 2 : 3);
                var circ = X * X + Y * Y;
                var rnd = hashRand(seed, i + 1);
                var k;
                switch (orderName) {
                case "Reading Order": k = [i]; break;
                case "Reverse Reading Order": k = [total - 1 - i]; break;
                case "Columns": k = [c * rows + r]; break;
                case "Reverse Columns": k = [(cols - 1 - c) * rows + (rows - 1 - r)]; break;
                case "Snake": k = [r * cols + (r % 2 === 0 ? c : cols - 1 - c)]; break;
                case "Diagonal": k = [r + c, c]; break;
                case "Spiral In": k = [spiral[r][c]]; break;
                case "Spiral Out": k = [total - 1 - spiral[r][c]]; break;
                case "Center Out": k = [circ, i]; break;
                case "Edges In": k = [Math.min(ex, ey), i]; break;
                case "Random": k = [state]; break;
                case "Left to Right": k = [c, ay, r]; break;
                case "Right to Left": k = [-c, ay, r]; break;
                case "Top to Bottom": k = [r, ax, c]; break;
                case "Bottom to Top": k = [-r, ax, c]; break;
                case "Four Corners In": k = [ex + ey, quad]; break;
                case "Four Corners Out": k = [quad, -(ex + ey)]; break;
                case "Horizontal Center Out": k = [ax, r, c]; break;
                case "Horizontal Center In": k = [-ax, r, c]; break;
                case "Vertical Center Out": k = [ay, c, r]; break;
                case "Vertical Center In": k = [-ay, c, r]; break;
                case "Diamond Out": k = [ax + ay, angle]; break;
                case "Diamond In": k = [-(ax + ay), angle]; break;
                case "Circular Out": k = [circ, angle]; break;
                case "Circular In": k = [-circ, angle]; break;
                case "X Pattern":
                    k = [Math.round(1000 * Math.abs(ax / Math.max(1, cols - 1) - ay / Math.max(1, rows - 1))), circ, angle];
                    break;
                case "Cross Pattern": k = [Math.min(ax, ay), circ, angle]; break;
                case "Checkerboard": k = [(r + c) % 2, i]; break;
                case "Alternate Checkerboard": k = [1 - (r + c) % 2, c, r]; break;
                case "Expanding Square": k = [Math.max(ax, ay), angle]; break;
                case "Contracting Square": k = [-Math.max(ax, ay), angle]; break;
                case "Random Scatter":
                    var sc = c * 0.7548776662 + r * 0.5698402909 + hashRand(seed, 7);
                    k = [sc - Math.floor(sc)];
                    break;
                case "Random Clusters":
                    k = [hashRand(seed, 1000 + Math.floor(r / 2) * 100 + Math.floor(c / 2)), r, c];
                    break;
                case "Alternating Rows": k = [r % 2, r, (r % 2 === 0 ? c : -c)]; break;
                case "Alternating Columns": k = [c % 2, c, (c % 2 === 0 ? r : -r)]; break;
                case "Burst From Center": k = [Math.floor(Math.sqrt(circ) / 2 + rnd * 1.6), rnd]; break;
                case "Burst From Corners": k = [Math.floor(Math.max(ex, ey) + rnd * 1.6), rnd]; break;
                case "Reverse Burst": k = [-Math.floor(Math.sqrt(circ) / 2 + rnd * 1.6), -rnd]; break;
                case "Chaotic Random":
                    k = [hashRand(seed, 500 + r) * 0.5 + hashRand(seed, 900 + c) * 0.5 + rnd * 0.35];
                    break;
                default: throw new Error("Unknown reveal order: " + orderName);
                }
                cells.push({ r: r, c: c, k: k, rank: 0 });
            }
        }

        cells.sort(function (a, b) {
            var j;
            for (j = 0; j < a.k.length; j++) {
                if (a.k[j] < b.k[j]) return -1;
                if (a.k[j] > b.k[j]) return 1;
            }
            if (a.r !== b.r) return a.r - b.r;
            return a.c - b.c;
        });

        var group = 0;
        for (i = 0; i < cells.length; i++) {
            if (i > 0 && cells[i].k[0] !== cells[i - 1].k[0]) group++;
            cells[i].rank = wave ? group : i;
        }
        cells.count = wave ? group + 1 : cells.length;
        return cells;
    }

    /* ------------------------------------------------------------------ line geometry */

    function positions(n, size, spacing, uneven, seed, salt) {
        var out = [], i, step = spacing > 0 ? spacing : size / (n + 1);
        for (i = 0; i < n; i++) {
            var p = spacing > 0 ? (i - (n - 1) / 2) * step : -size / 2 + step * (i + 1);
            if (uneven > 0) p += (hashRand(seed, salt + i) - 0.5) * step * uneven / 100;
            out.push(p);
        }
        return out;
    }

    // Lines are described relative to the grid centre.
    function makeLines(s) {
        var lines = [], i, W = s.gridW, Hh = s.gridH, half = s.strokeW / 2;
        function add(name, o, offset, len) {
            var size = (o === "H") ? Hh : W;
            lines.push({ name: name, o: o, off: offset, len: len, p: clamp(offset / size + 0.5, 0, 1), n: 0 });
        }
        var hp = positions(s.hLines, Hh, s.hSpace, s.uneven, s.seed, 100);
        var vp = positions(s.vLines, W, s.vSpace, s.uneven, s.seed, 300);
        for (i = 0; i < hp.length; i++) add("GRID_H_" + pad(i + 1), "H", hp[i], W);
        for (i = 0; i < vp.length; i++) add("GRID_V_" + pad(i + 1), "V", vp[i], Hh);
        if (s.border) {
            add("GRID_BORDER_TOP", "H", -Hh / 2 + half, W);
            add("GRID_BORDER_BOTTOM", "H", Hh / 2 - half, W);
            add("GRID_BORDER_LEFT", "V", -W / 2 + half, Hh);
            add("GRID_BORDER_RIGHT", "V", W / 2 - half, Hh);
        }
        if (s.center) {
            var hasH = false, hasV = false;
            for (i = 0; i < hp.length; i++) if (Math.abs(hp[i]) < 0.5) hasH = true;
            for (i = 0; i < vp.length; i++) if (Math.abs(vp[i]) < 0.5) hasV = true;
            if (!hasH) add("GRID_CENTER_H", "H", 0, W);
            if (!hasV) add("GRID_CENTER_V", "V", 0, Hh);
        }
        if (s.inset > 0) {
            add("GRID_INSET_TOP", "H", -Hh / 2 + s.inset, W - 2 * s.inset);
            add("GRID_INSET_BOTTOM", "H", Hh / 2 - s.inset, W - 2 * s.inset);
            add("GRID_INSET_LEFT", "V", -W / 2 + s.inset, Hh - 2 * s.inset);
            add("GRID_INSET_RIGHT", "V", W / 2 - s.inset, Hh - 2 * s.inset);
        }
        return lines;
    }

    // Per line, for all 20 patterns: delay (0..1), draw direction, and timing type.
    // Direction: 0 forward, 1 reverse, 2 from centre, 3 from both ends.
    // Type: 0 staggered, 1 full-length wipe line, 2 diagonal front.
    function makePatternTables(lines) {
        var i, p, L, byAxis = { H: [], V: [] }, nearest = { H: 9, V: 9 };
        for (i = 0; i < lines.length; i++) {
            byAxis[lines[i].o].push(lines[i]);
            nearest[lines[i].o] = Math.min(nearest[lines[i].o], Math.abs(lines[i].p - 0.5));
            lines[i].dt = []; lines[i].md = []; lines[i].ty = [];
        }
        function byPos(a, b) { return a.p - b.p; }
        byAxis.H.sort(byPos);
        byAxis.V.sort(byPos);
        for (i = 0; i < byAxis.H.length; i++) byAxis.H[i].n = i;
        for (i = 0; i < byAxis.V.length; i++) byAxis.V[i].n = i;

        for (p = 0; p < LINE_PATTERNS.length; p++) {
            var keys = [];
            for (i = 0; i < lines.length; i++) {
                L = lines[i];
                var h = (L.o === "H"), dist = Math.abs(L.p - 0.5), key = 0, mode = 0, type = 0;
                var seq = L.n * 2 + (h ? 0 : 1);
                switch (p) {
                case 0: key = seq; break;
                case 1: key = -seq; break;
                case 2: key = dist; break;
                case 3: key = -dist; break;
                case 5: key = h ? L.p : 2; break;
                case 6: key = h ? 2 : L.p; break;
                case 7: key = L.p; mode = L.n % 2; break;
                case 8: key = L.n % 2; break;
                case 9: key = (dist - nearest[L.o] < 0.0001) ? 0 : 1; break;
                case 10: key = dist; mode = 2; break;
                case 11: key = -dist; mode = 3; break;
                case 15: if (h) type = 1; else key = L.p; break;
                case 16: if (h) { type = 1; mode = 1; } else key = -L.p; break;
                case 17: if (h) key = L.p; else type = 1; break;
                case 18: if (h) key = -L.p; else { type = 1; mode = 1; } break;
                case 19: type = 2; break;
                default: key = 0; // live random patterns and Simultaneous
                }
                keys.push(Math.round(key * 100000) / 100000);
                L.md.push(mode);
                L.ty.push(type);
            }
            // Dense rank of the keys of staggered lines only.
            var uniq = [], sorted = [], j;
            for (i = 0; i < lines.length; i++) if (lines[i].ty[p] === 0) sorted.push(keys[i]);
            sorted.sort(function (a, b) { return a - b; });
            for (i = 0; i < sorted.length; i++) if (i === 0 || sorted[i] !== sorted[i - 1]) uniq.push(sorted[i]);
            for (i = 0; i < lines.length; i++) {
                var d = 0;
                if (lines[i].ty[p] === 2) d = lines[i].p;
                else if (uniq.length > 1) {
                    for (j = 0; j < uniq.length; j++) if (uniq[j] === keys[i]) d = j / (uniq.length - 1);
                }
                lines[i].dt.push(Math.round(d * 10000) / 10000);
            }
        }
    }

    /* ------------------------------------------------------------------ shared preview evaluators */

    // Mirrors lineCoreExpression() math so the live preview matches generated AE rigs.
    function evalLineState(line, index, total, s, progress01) {
        var pt = Math.round(Math.max(1, Math.min(LINE_PATTERNS.length, s.pattern))) - 1;
        var sy = Math.round(Math.max(1, Math.min(LINE_STYLES.length, s.style)));
        var ez = Math.round(s.easing);
        var steps = 6;
        var stag = clamp(s.stagger / 100, 0, 1) * 0.95;
        var rn = clamp(s.randomize / 100, 0, 1);
        var d = line.dt[pt];
        if (pt === 4) d = hashRank(index, total, s.seed, 0);
        if (pt === 12) d = hashRank(index, total, s.seed, 41);
        if (pt === 14) d = hashRand(s.seed, index + 500);
        d = clamp(d + (hashRand(s.seed, index + 100) - 0.5) * rn, 0, 1);

        var P = clamp(progress01, 0, 1);
        var ST = d * stag, LN = 1 - stag;
        if (line.ty[pt] === 1) { ST = 0; LN = 1; }
        if (line.ty[pt] === 2) { ST = d * 0.5; LN = 0.5; }
        if (LN < 0.0001) LN = 0.0001;

        var u = clamp((P - ST) / LN, 0, 1);
        var ev = evalEase(u, ez, steps);
        var e = clamp(ev, 0, 1);

        var md = line.md[pt];
        if (pt === 12) md = hashRand(s.seed, index + 60) > 0.5 ? 1 : 0;
        var dr = Math.round(s.direction);
        if (dr >= 2 && dr <= 5) md = dr - 2;
        if (dr === 6) md = index % 2;
        if (md < 2 && hashRand(s.seed, index + 200) < s.randDir / 100) md = 1 - md;

        var a = 0, b = 1, wm = 1, om = 1;
        var R = Math.max(1, Math.round(s.repeats));
        var IN = 3;
        var tk = Math.floor(P * 18);

        if (sy === 1) { b = e; }
        if (sy === 2) { a = e; }
        if (sy === 3) {
            a = clamp(evalEase(clamp((P * 2 - 1 - ST) / LN, 0, 1), ez, steps), 0, 1);
            b = clamp(evalEase(clamp((P * 2 - ST) / LN, 0, 1), ez, steps), 0, 1);
        }
        if (sy === 4) { b = 1 - e; }
        if (sy === 5) { b = e; md = 2; }
        if (sy === 6) { wm = 1 + IN * Math.sin(Math.PI * u); }
        if (sy === 7) {
            if (u <= 0) b = 0;
            else if (u < 1) om = (hashRand(s.seed, index * 31 + tk) < u * 0.8 + 0.1) ? 1 : 0;
        }
        if (sy === 8) {
            if (u <= 0) b = 0;
            else wm = 1 + IN * (1 - u);
        }
        if (sy === 9) {
            if (u <= 0) b = 0;
            else if (u < 1) {
                var gl = 0.1 + 0.7 * hashRand(s.seed, index * 7 + tk);
                a = hashRand(s.seed, index * 13 + tk) * (1 - gl);
                b = a + gl;
                om = 0.3 + 0.7 * hashRand(s.seed, index * 17 + tk);
                wm = 0.5 + 2 * hashRand(s.seed, index * 19 + tk);
            }
        }
        if (sy === 10) { b = clamp(e + Math.sin(u * Math.PI * 2 * (R + 2)) * 0.35 * Math.sin(Math.PI * u), 0, 1); }
        if (sy === 11) { if (u < 1) b = clamp(evalEase(u * R - Math.floor(u * R), ez, steps), 0, 1); }
        if (sy === 12) { b = e; md = (md < 2) ? (1 - md) : (5 - md); }
        if (sy === 13) { b = 0.5 - 0.5 * Math.cos(Math.PI * (Math.max(2, R) * 2 - 1) * e); }
        if (sy === 14) { b = evalEase(clamp(u * 4, 0, 1), 5, steps); if (u > 0) wm = 1 + IN * (1 - clamp(u * 2, 0, 1)); }
        if (ez === 6 && ev > 1) { wm *= 1 + (ev - 1) * 6; }

        var A = 0, B = 1;
        if (md === 0) { A = a; B = b; }
        if (md === 1) { A = 1 - b; B = 1 - a; }
        if (md >= 2) {
            var halfSeg = Math.max(0, b - a) / 2;
            A = 0.5 - halfSeg;
            B = 0.5 + halfSeg;
        }
        var t0 = clamp(s.trimStart / 100, 0, 1);
        var t1 = clamp(s.trimEnd / 100, 0, 1);
        A = t0 + A * (t1 - t0);
        B = t0 + B * (t1 - t0);
        if (hashRand(s.seed, index + 900) * 100 >= s.density) om = 0;

        var offsetFrac = ((s.trimOffset + (md === 3 ? 180 : 0)) / 360) % 1;
        if (offsetFrac < 0) offsetFrac += 1;

        return { a: A, b: B, wm: wm, om: om, off: offsetFrac, visible: (B - A > 0.001 && om > 0.001) };
    }

    // Mirrors cellExpression() math so the live preview matches generated AE rigs.
    function evalCellState(cell, index, rankCount, s, geom, progress01, kind) {
        var anim = cellAnimFor(s.cellAnim, kind);
        if (kind === "FLASH" && anim === 0) anim = 1;
        if (anim === 0) return { op: 1, sx: 1, sy: 1, dx: 0, dy: 0, rz: 0 };

        var rev = Math.max(1, kind === "FLASH" ? s.flashFrames : s.revealFrames);
        var stg = Math.max(0, s.staggerFrames);
        var total = Math.max(0, rankCount - 1) * stg + rev;
        var T = clamp(progress01, 0, 1) * total;
        var s0 = cell.rank * stg;
        s0 += (hashRand(s.seed, index + 100) - 0.5) * 2 * clamp(s.randTime / 100, 0, 1) * (total - rev);
        s0 = Math.max(0, Math.min(total - rev, s0));
        var el = T - s0;

        if (kind === "FLASH") {
            var fop = 0;
            if (el > 0.001 && el < rev - 0.001) {
                fop = clamp(el, 0, 1) * clamp(1 - Math.max(0, el - 1) / Math.max(1, rev - 1), 0, 1);
            }
            return { op: fop * clamp(s.flashIntensity / 100, 0, 1), sx: 1, sy: 1, dx: 0, dy: 0, rz: 0 };
        }

        var u = clamp(el / rev, 0, 1);
        if (u > 0.9999) u = 1;
        var e = evalEase(u, Math.round(s.easing), 6);
        var op = u > 0 ? 1 : 0, sx = 1, sy = 1, dx = 0, dy = 0, rz = 0;
        var dist = Math.round(Math.max(geom.cw, geom.ch));
        var tk = Math.floor(T);

        if (anim === 1) { op = clamp(e, 0, 1); }
        if (anim === 2) { sx = sy = Math.max(0, e); }
        if (anim === 3) { sx = sy = 1 + (1 - e); op = clamp(u * 3, 0, 1); }
        if (anim === 4) { sx = sy = evalEase(u, 6, 1); }
        if (anim === 5) {
            op = u < 1 ? 1 : 0;
            sx = sy = (u < 0.35) ? (1 + u / 0.35 * 0.25) : (1.25 * (1 - (u - 0.35) / 0.65));
        }
        if (anim === 6) { op = clamp(e, 0, 1); sx = sy = 0.5 + 0.5 * e; }
        var sd = anim - 7;
        if (anim === 11) sd = Math.floor(hashRand(s.seed, index + 300) * 4);
        if (anim >= 7 && anim <= 11) {
            op = clamp(u * 2, 0, 1);
            if (sd === 0) dx = -(1 - e) * dist;
            if (sd === 1) dx = (1 - e) * dist;
            if (sd === 2) dy = -(1 - e) * dist;
            if (sd === 3) dy = (1 - e) * dist;
        }
        if (anim === 12) { rz = (1 - e) * 90; sx = sy = Math.max(0, e); }
        if (anim === 13) { sx = Math.max(0, e); sy = 1 + 0.2 * Math.sin(Math.PI * u); }
        if (anim === 14 && u > 0 && u < 1) {
            op = hashRand(s.seed, index * 7 + tk) > 0.35 ? 1 : 0;
            dx = (hashRand(s.seed, index * 11 + tk) - 0.5) * dist * (1 - u);
            sx = 1 + (hashRand(s.seed, index * 13 + tk) - 0.5) * (1 - u);
        }
        if (anim === 15 && u > 0 && u < 1) { op = (Math.floor(u * 8) % 2 === 0) ? 1 : 0; }
        if (anim === 16 && u > 0 && u < 1) {
            op = (u < 0.25) ? 1 : ((u < 0.5) ? 0.1 : (0.5 + (u - 0.5)));
            sx = sy = 1 + 0.3 * (1 - u);
        }
        return { op: clamp(op, 0, 1), sx: Math.max(0, sx), sy: Math.max(0, sy), dx: dx, dy: dy, rz: rz };
    }

    function validatePreview(s, compW, compH) {
        if (s.gridW > compW * 4 || s.gridH > compH * 4) return "Grid dimensions exceed 4x comp size.";
        if (s.inset > 0 && s.inset * 2 >= Math.min(s.gridW, s.gridH)) return "Inset is too large for the grid.";
        if ((s.gridW - (s.cols - 1) * s.gap) / s.cols < 1 || (s.gridH - (s.rows - 1) * s.gap) / s.rows < 1) {
            return "Cell gap is too large for this grid.";
        }
        return "";
    }

    function buildRectPath(g, cx, cy, w, h, rotDeg) {
        g.newPath();
        if (Math.abs(rotDeg) < 0.05) {
            g.rectPath(cx - w / 2, cy - h / 2, w, h);
        } else {
            var rad = rotDeg * Math.PI / 180;
            var cs = Math.cos(rad), sn = Math.sin(rad);
            var hw = w / 2, hh = h / 2;
            var px = [-hw, hw, hw, -hw];
            var py = [-hh, -hh, hh, hh];
            g.moveTo(cx + px[0] * cs - py[0] * sn, cy + px[0] * sn + py[0] * cs);
            g.lineTo(cx + px[1] * cs - py[1] * sn, cy + px[1] * sn + py[1] * cs);
            g.lineTo(cx + px[2] * cs - py[2] * sn, cy + px[2] * sn + py[2] * cs);
            g.lineTo(cx + px[3] * cs - py[3] * sn, cy + px[3] * sn + py[3] * cs);
            g.closePath();
        }
    }

    function strokeLineSeg(g, pen, x1, y1, x2, y2) {
        g.newPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.strokePath(pen);
    }

    function getActiveCompDims() {
        var comp = (app.project && app.project.activeItem instanceof CompItem) ? app.project.activeItem : null;
        if (comp) return { w: comp.width, h: comp.height, hasComp: true, comp: comp };
        return { w: 1920, h: 1080, hasComp: false, comp: null };
    }

    /* ------------------------------------------------------------------ expressions */

    var EASE_FN = [
        "function E(x,m,n){",
        " if(x<=0){return 0;} if(x>=1){return 1;}",
        " if(m==2){return x*x*x;}",
        " if(m==3){return 1-Math.pow(1-x,3);}",
        " if(m==4){return (x<0.5)?(4*x*x*x):(1-Math.pow(2-2*x,3)/2);}",
        " if(m==5){return 1-Math.pow(2,-10*x);}",
        " if(m==6){return 1+2.70158*Math.pow(x-1,3)+1.70158*Math.pow(x-1,2);}",
        " if(m==7){return Math.floor(x*n)/n;}",
        " return x;",
        "}"
    ].join("\n");

    function lineCoreExpression(ctrlName, index, total, line, result) {
        return [
            "var A=0,B=1,WM=1,OM=1,OF=0,SD=1;",
            "function CL(v){return v<0?0:(v>1?1:v);}",
            "function H(n){var v=Math.sin(n*12.9898+SD*78.233)*43758.5453;return v-Math.floor(v);}",
            "function RK(me,salt){var k=0,m=H(me+salt),j,o;for(j=0;j<" + total + ";j++){o=H(j+salt);if(o<m){k++;}}return k/Math.max(1," + (total - 1) + ");}",
            "function F(n,d){try{return effect(n)(1).value;}catch(e){return d;}}",
            "function Q(p){return CL((p-ST)/LN);}",
            EASE_FN,
            "var ST=0,LN=1;",
            "try{",
            "var C=thisComp.layer(" + q(ctrlName) + ");",
            "function G(n){return C.effect(n)(1).value;}",
            "if(G(\"Enable Master Link\")>0.5 && F(\"Link To Master\",1)>0.5){",
            " var I=" + index + ",N=" + total + ";",
            " var DT=[" + line.dt.join(",") + "];",
            " var MD=[" + line.md.join(",") + "];",
            " var TY=[" + line.ty.join(",") + "];",
            " SD=Math.round(G(\"Random Seed\"));",
            " var pt=Math.round(Math.max(1,Math.min(20,G(\"Line Pattern\"))))-1;",
            " var sy=Math.round(Math.max(1,Math.min(14,G(\"Animation Style\"))));",
            " var ez=Math.round(G(\"Easing\"));",
            " var steps=Math.max(1,Math.round(G(\"Step Count\")));",
            " var stag=CL(G(\"Stagger (%)\")/100)*0.95;",
            " var rn=CL(G(\"Randomization (%)\")/100);",
            " var d=DT[pt];",
            " if(pt==4){d=RK(I,0);}",
            " if(pt==12){d=RK(I,41);}",
            " if(pt==14){d=H(I+500);}",
            " d=CL(d+(H(I+100)-0.5)*rn);",
            " var P=CL(G(\"Animation Progress (%)\")/100);",
            " if(G(\"Auto Animate\")>0.5){",
            "  var el=time-G(\"Auto Start (s)\")-d*(N-1)*G(\"Per-Line Delay (frames)\")*thisComp.frameDuration;",
            "  var cy=el*G(\"Speed (%)\")/100/Math.max(0.01,G(\"Duration (s)\"));",
            "  var lp=Math.round(G(\"Loops (0 = forever)\"));",
            "  if(cy<=0){P=0;}else if(lp>0 && cy>=lp){P=1;}else{P=cy-Math.floor(cy);}",
            " }",
            " ST=d*stag;LN=1-stag;",
            " if(TY[pt]==1){ST=0;LN=1;}",
            " if(TY[pt]==2){ST=d*0.5;LN=0.5;}",
            " ST+=F(\"Line Delay (%)\",0)/100;",
            " var u=Q(P),ev=E(u,ez,steps),e=CL(ev);",
            " var md=MD[pt];",
            " if(pt==12){md=H(I+60)>0.5?1:0;}",
            " var dr=Math.round(G(\"Direction\"));",
            " if(dr>=2 && dr<=5){md=dr-2;}",
            " if(dr==6){md=I%2;}",
            " if(md<2 && H(I+200)<G(\"Random Direction (%)\")/100){md=1-md;}",
            " var a=0,b=1;",
            " var R=Math.max(1,Math.round(G(\"Line Repeats\")));",
            " var IN=G(\"Flash Intensity (%)\")/100;",
            " var tk=Math.floor(time*Math.max(1,G(\"Glitch Rate (per s)\")));",
            " if(sy==1){b=e;}",
            " if(sy==2){a=e;}",
            " if(sy==3){a=CL(E(Q(P*2-1),ez,steps));b=CL(E(Q(P*2),ez,steps));}",
            " if(sy==4){b=1-e;}",
            " if(sy==5){b=e;md=2;}",
            " if(sy==6){WM=1+IN*Math.sin(Math.PI*u);}",
            " if(sy==7){if(u<=0){b=0;}else if(u<1){OM=(H(I*31+tk)<u*0.8+0.1)?1:0;}}",
            " if(sy==8){if(u<=0){b=0;}else{WM=1+IN*(1-u);}}",
            " if(sy==9){if(u<=0){b=0;}else if(u<1){var gl=0.1+0.7*H(I*7+tk);a=H(I*13+tk)*(1-gl);b=a+gl;OM=0.3+0.7*H(I*17+tk);WM=0.5+2*H(I*19+tk);}}",
            " if(sy==10){b=CL(e+Math.sin(u*Math.PI*2*(R+2))*0.35*Math.sin(Math.PI*u));}",
            " if(sy==11){if(u<1){b=CL(E(u*R-Math.floor(u*R),ez,steps));}}",
            " if(sy==12){b=e;if(md<2){md=1-md;}else{md=5-md;}}",
            " if(sy==13){b=0.5-0.5*Math.cos(Math.PI*(Math.max(2,R)*2-1)*e);}",
            " if(sy==14){b=E(CL(u*4),5,steps);if(u>0){WM=1+IN*(1-CL(u*2));}}",
            " if(ez==6 && ev>1){WM*=1+(ev-1)*6;}",
            " if(F(\"Reverse Direction\",0)>0.5){if(md<2){md=1-md;}else{md=5-md;}}",
            " if(md==0){A=a;B=b;}",
            " if(md==1){A=1-b;B=1-a;}",
            " if(md>=2){var half=Math.max(0,b-a)/2;A=0.5-half;B=0.5+half;}",
            " OF=G(\"Trim Offset (deg)\")+(md==3?180:0);",
            " var t0=CL(G(\"Trim Start (%)\")/100),t1=CL(G(\"Trim End (%)\")/100);",
            " A=t0+A*(t1-t0);B=t0+B*(t1-t0);",
            " B=A+(B-A)*CL(G(\"Global Reveal (%)\")/100);",
            " if(H(I+900)*100>=G(\"Line Density (%)\")){OM=0;}",
            "}",
            "}catch(err){A=0;B=1;WM=1;OM=1;OF=0;}",
            result
        ].join("\n");
    }

    // Small wrapper used by every linked property: falls back to the property's own value.
    function linked(ctrlName, body) {
        return [
            "var out=value;",
            "try{",
            "var C=thisComp.layer(" + q(ctrlName) + ");",
            "var on=C.effect(\"Enable Master Link\")(1).value>0.5;",
            "try{on=on && effect(\"Link To Master\")(1).value>0.5;}catch(e0){}",
            "if(on){" + body + "}",
            "}catch(err){out=value;}",
            "out"
        ].join("\n");
    }

    function cellExpression(ctrlName, cellIndex, anim, prop, kind) {
        var src = [
            "var out=value,SD=1;",
            "function CL(v){return v<0?0:(v>1?1:v);}",
            "function H(n){var v=Math.sin(n*12.9898+SD*78.233)*43758.5453;return v-Math.floor(v);}",
            EASE_FN,
            "try{",
            "var C=thisComp.layer(" + q(ctrlName) + ");",
            "function G(n){return C.effect(n)(1).value;}",
            "var on=G(\"Enable Master Link\")>0.5;",
            "try{on=on && effect(\"Link To Master\")(1).value>0.5;}catch(e0){}",
            "if(on){",
            " SD=Math.round(G(\"Random Seed\"));",
            " var I=" + cellIndex + ";",
            " var rev=Math.max(1,G(\"Reveal Frames\")),stg=Math.max(0,G(\"Stagger Frames\"));",
            " var total=Math.max(0,G(\"Rank Count\")-1)*stg+rev;",
            " var T=CL(G(\"Reveal Progress (%)\")/100)*total;",
            " if(G(\"Auto Animate\")>0.5){T=(time-G(\"Auto Start (s)\"))*G(\"Speed (%)\")/100/thisComp.frameDuration;}",
            " var s0=effect(\"Reveal Rank\")(1).value*stg;",
            " s0+=(H(I+100)-0.5)*2*CL(G(\"Random Timing (%)\")/100)*(total-rev);",
            " s0=Math.max(0,Math.min(total-rev,s0));",
            " var el=T-s0;"
        ];
        if (kind === "FLASH") {
            src.push(
                " var op=0;",
                " if(el>0.001 && el<rev-0.001){op=CL(el)*CL(1-Math.max(0,el-1)/Math.max(1,rev-1));}",
                " out=value*op*G(\"Flash Intensity (%)\")/100;"
            );
        } else {
            src.push(
                " var u=CL(el/rev);if(u>0.9999){u=1;}",
                " var ez=Math.round(G(\"Easing\")),steps=Math.max(1,Math.round(G(\"Step Count\")));",
                " var e=E(u,ez,steps);",
                " var an=" + anim + ";",
                " var op=u>0?1:0,sx=1,sy=1,dx=0,dy=0,rz=0;",
                " var dist=G(\"Slide Distance (px)\"),tk=Math.floor(time/thisComp.frameDuration);",
                " if(an==1){op=CL(e);}",
                " if(an==2){sx=sy=Math.max(0,e);}",
                " if(an==3){sx=sy=1+(1-e);op=CL(u*3);}",
                " if(an==4){sx=sy=E(u,6,1);}",
                " if(an==5){op=u<1?1:0;sx=sy=(u<0.35)?(1+u/0.35*0.25):(1.25*(1-(u-0.35)/0.65));}",
                " if(an==6){op=CL(e);sx=sy=0.5+0.5*e;}",
                " var sd=an-7;if(an==11){sd=Math.floor(H(I+300)*4);}",
                " if(an>=7 && an<=11){op=CL(u*2);if(sd==0){dx=-(1-e)*dist;}if(sd==1){dx=(1-e)*dist;}if(sd==2){dy=-(1-e)*dist;}if(sd==3){dy=(1-e)*dist;}}",
                " if(an==12){rz=(1-e)*G(\"Rotation Amount (deg)\");sx=sy=Math.max(0,e);}",
                " if(an==13){sx=Math.max(0,e);sy=1+0.2*Math.sin(Math.PI*u);}",
                " if(an==14 && u>0 && u<1){op=H(I*7+tk)>0.35?1:0;dx=(H(I*11+tk)-0.5)*dist*(1-u);sx=1+(H(I*13+tk)-0.5)*(1-u);}",
                " if(an==15 && u>0 && u<1){op=(Math.floor(u*8)%2==0)?1:0;}",
                " if(an==16 && u>0 && u<1){op=(u<0.25)?1:((u<0.5)?0.1:(0.5+(u-0.5)));sx=sy=1+0.3*(1-u);}"
            );
            if (prop === "opacity") src.push(" out=value*op;");
            if (prop === "scale") src.push(" out=[value[0]*sx,value[1]*sy];");
            if (prop === "position") src.push(" out=value+[dx,dy];");
            if (prop === "rotation") src.push(" out=value+rz;");
        }
        src.push("}", "}catch(err){out=value;}", "out");
        return src.join("\n");
    }

    /* ------------------------------------------------------------------ AE helpers */

    function xf(layer, matchName) { return layer.property("ADBE Transform Group").property(matchName); }

    function addControl(layer, matchName, name, value) {
        var effect = layer.property("ADBE Effect Parade").addProperty(matchName);
        effect.name = name;
        // Set immediately: adding another effect invalidates this reference in AE.
        if (value !== undefined) effect.property(1).setValue(value);
    }
    function slider(layer, name, v) { addControl(layer, "ADBE Slider Control", name, v); }
    function checkbox(layer, name, v) { addControl(layer, "ADBE Checkbox Control", name, v ? 1 : 0); }
    function ctl(layer, name) { return layer.property("ADBE Effect Parade").property(name).property(1); }

    function setIfFree(layer, name, v) {
        var p = ctl(layer, name);
        if (p.numKeys === 0) p.setValue(v);
    }

    function setExpr(prop, src, ctx) {
        prop.expression = src;
        if (prop.expressionError && !ctx.exprError) ctx.exprError = prop.expressionError;
    }

    function findFolder() {
        var i, it;
        for (i = 1; i <= app.project.numItems; i++) {
            it = app.project.item(i);
            if (it instanceof FolderItem && it.name === FOLDER_NAME) return it;
        }
        return null;
    }

    function nextId() {
        var max = 0, i, j, it;
        var re = /(^|[_\[ \|])G(\d\d+)($|[_\] \|])/;
        function look(s) {
            var m = re.exec(String(s));
            if (m && parseInt(m[2], 10) > max) max = parseInt(m[2], 10);
        }
        for (i = 1; i <= app.project.numItems; i++) {
            it = app.project.item(i);
            look(it.name);
            if (it instanceof CompItem) {
                for (j = 1; j <= it.numLayers; j++) {
                    look(it.layer(j).name);
                    look(it.layer(j).comment);
                }
            }
        }
        return "G" + pad(max + 1);
    }

    function newPrecomp(ctx, name) {
        var h = ctx.host;
        var comp = app.project.items.addComp(safeName(name), h.width, h.height, h.pixelAspect, h.duration, h.frameRate);
        ctx.created.push(comp);
        if (!ctx.folder) {
            ctx.folder = findFolder();
            if (!ctx.folder) {
                ctx.folder = app.project.items.addFolder(FOLDER_NAME);
                ctx.created.unshift(ctx.folder);
            }
        }
        comp.parentFolder = ctx.folder;
        return comp;
    }

    function newNull(ctx, comp, name) {
        var n = comp.layers.addNull(comp.duration);
        ctx.created.push(n.source);
        ctx.created.push(n);
        n.name = name;
        n.label = 9;
        return n;
    }

    function addPrecompLayer(ctx, comp, name) {
        var layer = ctx.host.layers.add(comp);
        ctx.created.push(layer);
        layer.name = name;
        return layer;
    }

    function addEffects(layer, s, ctx) {
        function add(matchName, label, values) {
            try {
                var parade = layer.property("ADBE Effect Parade");
                if (!parade.canAddProperty(matchName)) throw new Error("not available");
                var effect = parade.addProperty(matchName);
                var i;
                for (i = 0; i < values.length; i++) {
                    try { effect.property(values[i][0]).setValue(values[i][1]); }
                    catch (e1) { ctx.warnings.push(label + ": one setting kept its default."); }
                }
            } catch (e) {
                ctx.warnings.push(label + " could not be added.");
            }
        }
        if (s.posterize > 0) add("ADBE Posterize Time", "Posterize Time", [["ADBE Posterize Time-0001", s.posterize]]);
        if (s.turb > 0) add("ADBE Turbulent Displace", "Turbulent Displace", [["ADBE Turbulent Displace-0002", s.turb], ["ADBE Turbulent Displace-0003", 20]]);
        if (s.dirBlur > 0) add("ADBE Motion Blur", "Directional Blur", [["ADBE Motion Blur-0001", 90], ["ADBE Motion Blur-0002", s.dirBlur]]);
        if (s.boxBlur > 0) add("ADBE Box Blur2", "Fast Box Blur", [["ADBE Box Blur2-0001", s.boxBlur]]);
        if (s.exposure !== 0) add("ADBE Exposure2", "Exposure", [["ADBE Exposure2-0003", s.exposure]]);
        if (s.glow) add("ADBE Glo2", "Glow", [["ADBE Glo2-0002", 153], ["ADBE Glo2-0003", 25], ["ADBE Glo2-0004", 1.2]]);
    }

    function hasEffects(s) {
        return s.glow || s.posterize > 0 || s.turb > 0 || s.dirBlur > 0 || s.boxBlur > 0 || s.exposure !== 0;
    }

    /* ------------------------------------------------------------------ outline builder */

    function buildLineLayer(ctx, comp, s, line, id) {
        var layer = comp.layers.addShape();
        ctx.created.push(layer);
        layer.name = line.name + " [" + id + "]";
        layer.comment = TAG + "|" + id + "|LINE";
        layer.label = line.o === "H" ? 8 : 14;

        var group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        group.name = "Shape 1";
        var contents = group.property("ADBE Vectors Group");

        var path = contents.addProperty("ADBE Vector Shape - Group");
        path.name = "Path 1";
        var shape = new Shape();
        var h = line.len / 2;
        shape.vertices = line.o === "H" ? [[-h, 0], [h, 0]] : [[0, -h], [0, h]];
        shape.inTangents = [[0, 0], [0, 0]];
        shape.outTangents = [[0, 0], [0, 0]];
        shape.closed = false;
        path.property("ADBE Vector Shape").setValue(shape);

        var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
        stroke.name = "Stroke 1";
        var w = s.strokeW * (1 + (hashRand(s.seed, 700 + line.index) - 0.5) * 2 * s.randWidth / 100);
        w = Math.max(0.1, w);
        stroke.property("ADBE Vector Stroke Color").setValue(s.color);
        stroke.property("ADBE Vector Stroke Opacity").setValue(s.strokeOp);
        stroke.property("ADBE Vector Stroke Width").setValue(w);
        line.width = w;

        var trim = contents.addProperty("ADBE Vector Filter - Trim");
        trim.name = "Trim Paths 1";

        var cx = comp.width / 2 + s.offX, cy = comp.height / 2 + s.offY;
        xf(layer, "ADBE Position").setValue(line.o === "H" ? [cx, cy + line.off] : [cx + line.off, cy]);
        return layer;
    }

    function lineProps(layer) {
        var contents = layer.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
        var stroke = contents.property("Stroke 1");
        var trim = contents.property("Trim Paths 1");
        return {
            start: trim.property("ADBE Vector Trim Start"),
            end: trim.property("ADBE Vector Trim End"),
            offset: trim.property("ADBE Vector Trim Offset"),
            width: stroke.property("ADBE Vector Stroke Width"),
            strokeOpacity: stroke.property("ADBE Vector Stroke Opacity"),
            color: stroke.property("ADBE Vector Stroke Color"),
            opacity: xf(layer, "ADBE Opacity")
        };
    }

    function restProgress(styleIndex) {
        if (styleIndex === 2 || styleIndex === 4) return 0;
        if (styleIndex === 3) return 50;
        return 100;
    }

    function buildController(ctx, comp, s, id) {
        var c = newNull(ctx, comp, "GRID_MASTER_CONTROL_" + id);
        c.comment = TAG + "|" + id + "|LINECTRL|" + (s.rig ? 1 : 0);
        xf(c, "ADBE Position").setValue([comp.width / 2 + s.offX, comp.height / 2 + s.offY]);

        checkbox(c, "Enable Master Link", true);
        slider(c, "Global Opacity (%)", 100);
        slider(c, "Global Scale (%)", 100);
        addControl(c, "ADBE Angle Control", "Global Rotation", 0);
        slider(c, "Global Position X", 0);
        slider(c, "Global Position Y", 0);
        slider(c, "Stroke Width (px)", s.strokeW);
        slider(c, "Stroke Opacity (%)", s.strokeOp);
        addControl(c, "ADBE Color Control", "Stroke Color", s.color);
        slider(c, "Global Reveal (%)", 100);
        slider(c, "Trim Start (%)", s.trimStart);
        slider(c, "Trim End (%)", s.trimEnd);
        slider(c, "Trim Offset (deg)", s.trimOffset);
        if (s.rig) {
            slider(c, "Animation Progress (%)", s.progress < 0 ? restProgress(s.style) : s.progress);
            slider(c, "Line Pattern", s.pattern);
            slider(c, "Animation Style", s.style);
            slider(c, "Easing", s.easing);
            slider(c, "Step Count", 6);
            slider(c, "Direction", s.direction);
            slider(c, "Stagger (%)", s.stagger);
            slider(c, "Randomization (%)", s.randomize);
            slider(c, "Random Direction (%)", s.randDir);
            slider(c, "Line Density (%)", s.density);
            slider(c, "Random Seed", s.seed);
            slider(c, "Line Repeats", s.repeats);
            slider(c, "Flash Intensity (%)", 300);
            slider(c, "Glitch Rate (per s)", 18);
            checkbox(c, "Auto Animate", s.auto);
            slider(c, "Auto Start (s)", s.startAt);
            slider(c, "Duration (s)", s.duration);
            slider(c, "Speed (%)", 100);
            slider(c, "Loops (0 = forever)", s.loops);
            slider(c, "Per-Line Delay (frames)", 0);
        }
        return c;
    }

    function rigController(ctx, c) {
        setExpr(xf(c, "ADBE Position"), "value+[effect(\"Global Position X\")(1).value,effect(\"Global Position Y\")(1).value]", ctx);
        setExpr(xf(c, "ADBE Scale"), "value*effect(\"Global Scale (%)\")(1).value/100", ctx);
        setExpr(xf(c, "ADBE Rotate Z"), "value+effect(\"Global Rotation\")(1).value", ctx);
    }

    function rigLine(ctx, layer, s, line, total, ctrlName) {
        checkbox(layer, "Link To Master", s.link);
        if (s.individual && s.rig) {
            slider(layer, "Line Delay (%)", 0);
            checkbox(layer, "Reverse Direction", false);
        }
        var p;
        if (s.rig) {
            addControl(layer, "ADBE Point Control", "zSegment (computed)");
            slider(layer, "zOffset (computed)", 0);
            addControl(layer, "ADBE Point Control", "zLook (computed)");
            setExpr(ctl(layer, "zSegment (computed)"), lineCoreExpression(ctrlName, line.index, total, line, "[A*100,B*100]"), ctx);
            setExpr(ctl(layer, "zOffset (computed)"), lineCoreExpression(ctrlName, line.index, total, line, "OF"), ctx);
            setExpr(ctl(layer, "zLook (computed)"), lineCoreExpression(ctrlName, line.index, total, line, "[WM*100,OM*100]"), ctx);
            p = lineProps(layer);
            setExpr(p.start, "var s=effect(\"zSegment (computed)\")(1).value;Math.min(Math.max(value,s[0]),s[1])", ctx);
            setExpr(p.end, "var s=effect(\"zSegment (computed)\")(1).value;s[1]*value/100", ctx);
            setExpr(p.offset, "value+effect(\"zOffset (computed)\")(1).value", ctx);
        } else {
            p = lineProps(layer);
            var G = "function G(n){return C.effect(n)(1).value;}";
            setExpr(p.start, linked(ctrlName, G + "out=Math.max(value,G(\"Trim Start (%)\"));"), ctx);
            setExpr(p.end, linked(ctrlName, G + "var a=G(\"Trim Start (%)\"),b=G(\"Trim End (%)\");out=(a+(b-a)*G(\"Global Reveal (%)\")/100)*value/100;"), ctx);
            setExpr(p.offset, linked(ctrlName, "out=value+C.effect(\"Trim Offset (deg)\")(1).value;"), ctx);
        }
        var look0 = s.rig ? "*effect(\"zLook (computed)\")(1).value[0]/100" : "";
        var look1 = s.rig ? "*effect(\"zLook (computed)\")(1).value[1]/100" : "";
        p = lineProps(layer);
        setExpr(p.width, linked(ctrlName, "out=C.effect(\"Stroke Width (px)\")(1).value*value/" + line.width + look0 + ";"), ctx);
        setExpr(p.strokeOpacity, linked(ctrlName, "out=C.effect(\"Stroke Opacity (%)\")(1).value*value/" + Math.max(0.1, s.strokeOp) + look1 + ";"), ctx);
        setExpr(p.color, linked(ctrlName, "out=C.effect(\"Stroke Color\")(1).value;"), ctx);
        setExpr(p.opacity, linked(ctrlName, "out=value*C.effect(\"Global Opacity (%)\")(1).value/100;"), ctx);
    }

    function buildOutline(ctx, s, id) {
        var lines = makeLines(s), i, layers = [];
        makePatternTables(lines);
        for (i = 0; i < lines.length; i++) lines[i].index = i;

        var comp = s.outlinePrecomp ? newPrecomp(ctx, id + "_OUTLINE - " + ctx.host.name) : ctx.host;
        // Reverse creation order so GRID_H_01 ends up at the top of the stack.
        for (i = lines.length - 1; i >= 0; i--) layers[i] = buildLineLayer(ctx, comp, s, lines[i], id);

        if (s.controller) {
            var c = buildController(ctx, comp, s, id);
            // Parent while the controller is at identity, then add its expressions.
            for (i = 0; i < layers.length; i++) layers[i].parent = c;
            rigController(ctx, c);
            for (i = 0; i < layers.length; i++) rigLine(ctx, layers[i], s, lines[i], lines.length, c.name);
        }

        if (s.outlinePrecomp) {
            var pre = addPrecompLayer(ctx, comp, "GRID_OUTLINE [" + id + "]");
            addEffects(pre, s, ctx);
        } else if (hasEffects(s)) {
            var adj = ctx.host.layers.addSolid([1, 1, 1], "GRID_FX [" + id + "]", ctx.host.width, ctx.host.height, ctx.host.pixelAspect, ctx.host.duration);
            ctx.created.push(adj.source);
            ctx.created.push(adj);
            adj.adjustmentLayer = true;
            addEffects(adj, s, ctx);
            ctx.warnings.push("Outline effects are on the GRID_FX adjustment layer, which also affects layers below it. Use 'Outline in its own precomp' to isolate them.");
        }
    }

    /* ------------------------------------------------------------------ cell builder */

    function cellProps(layer) {
        return {
            opacity: xf(layer, "ADBE Opacity"),
            scale: xf(layer, "ADBE Scale"),
            position: xf(layer, "ADBE Position"),
            rotation: xf(layer, "ADBE Rotate Z")
        };
    }

    function animChannels(anim, kind) {
        if (kind === "FLASH") return ["opacity"];
        var list = ["opacity"];
        if ((anim >= 2 && anim <= 6) || anim === 12 || anim === 13 || anim === 14 || anim === 16) list.push("scale");
        if ((anim >= 7 && anim <= 11) || anim === 14) list.push("position");
        if (anim === 12) list.push("rotation");
        return list;
    }

    function rigCell(ctx, layer, ctrlName, index, anim, kind) {
        var props = cellProps(layer), names = ["opacity", "scale", "position", "rotation"], i;
        for (i = 0; i < names.length; i++) if (props[names[i]].expression !== "") props[names[i]].expression = "";
        var list = animChannels(anim, kind);
        for (i = 0; i < list.length; i++) setExpr(props[list[i]], cellExpression(ctrlName, index, anim, list[i], kind), ctx);
    }

    function cellRest(anim, kind) {
        return (kind === "FLASH" || anim === 5) ? 0 : 100;
    }

    function cellAnimFor(anim, kind) {
        // A matte cell must stay visible once revealed, so "Pop Out" becomes "Pop In".
        return (kind === "MATTE" && anim === 5) ? 4 : anim;
    }

    function buildCells(ctx, s, id, kind) {
        var comp = newPrecomp(ctx, id + "_" + kind + " - " + ctx.host.name);
        var order = makeOrder(s.rows, s.cols, s.order, s.seed, s.wave);
        var geom = cellGeometry(s, comp.width, comp.height);
        var cw = geom.cw, ch = geom.ch, x0 = geom.x0, y0 = geom.y0;
        var anim = cellAnimFor(s.cellAnim, kind);
        if (kind === "FLASH" && anim === 0) anim = 1;
        var rig = anim > 0;
        var ctrl = null, i, byIndex = [];

        for (i = 0; i < order.length; i++) byIndex[order[i].r * s.cols + order[i].c] = order[i];

        for (i = byIndex.length - 1; i >= 0; i--) {
            var cell = byIndex[i];
            var layer = comp.layers.addShape();
            ctx.created.push(layer);
            layer.name = kind + " R" + pad(cell.r + 1) + " C" + pad(cell.c + 1);
            layer.comment = TAG + "|" + id + "|CELL|" + cell.r + "|" + cell.c;

            var group = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
            group.name = "Cell Rectangle";
            var contents = group.property("ADBE Vectors Group");
            var rect = contents.addProperty("ADBE Vector Shape - Rect");
            // Half-pixel bleed hides anti-aliasing seams between touching matte/flash cells.
            var bleed = (s.gap === 0 && kind !== "CELLS") ? 0.5 : 0;
            rect.property("ADBE Vector Rect Size").setValue([cw + bleed, ch + bleed]);

            var white = true, outlineOnly = false;
            if (kind === "CELLS") {
                if (s.fillMode === 1) white = false;
                if (s.fillMode === 2) white = ((cell.r + cell.c) % 2 === 0);
                if (s.invert) white = !white;
                outlineOnly = (s.fillMode === 3);
                if (s.cellBorders || outlineOnly) {
                    var st = contents.addProperty("ADBE Vector Graphic - Stroke");
                    var bw = s.strokeW * (1 + (hashRand(s.seed, 800 + i) - 0.5) * 2 * s.randWidth / 100);
                    st.property("ADBE Vector Stroke Color").setValue(s.invert ? [1 - s.color[0], 1 - s.color[1], 1 - s.color[2]] : s.color);
                    st.property("ADBE Vector Stroke Width").setValue(Math.max(0.1, bw));
                    st.property("ADBE Vector Stroke Opacity").setValue(s.strokeOp);
                }
            }
            if (!outlineOnly) {
                var fill = contents.addProperty("ADBE Vector Graphic - Fill");
                fill.property("ADBE Vector Fill Color").setValue(white ? [1, 1, 1] : [0, 0, 0]);
                fill.property("ADBE Vector Fill Opacity").setValue(100);
            }

            xf(layer, "ADBE Position").setValue([x0 + cw / 2 + cell.c * (cw + s.gap), y0 + ch / 2 + cell.r * (ch + s.gap)]);
            if (kind === "CELLS") {
                var sc = 100 * (1 - hashRand(s.seed, 1100 + i) * s.randScale / 100);
                xf(layer, "ADBE Scale").setValue([sc, sc]);
                xf(layer, "ADBE Rotate Z").setValue((hashRand(s.seed, 1300 + i) - 0.5) * 2 * s.randRot);
                xf(layer, "ADBE Opacity").setValue(s.cellOp * (1 - hashRand(s.seed, 1500 + i) * s.randOp / 100));
            }
            if (rig) {
                slider(layer, "Reveal Rank", cell.rank);
                checkbox(layer, "Link To Master", s.link);
            }
        }

        if (rig && s.controller) {
            ctrl = newNull(ctx, comp, id + "_" + kind + "_CONTROL");
            ctrl.comment = TAG + "|" + id + "|CELLCTRL|" + kind + "|" + s.rows + "|" + s.cols;
            ctrl.enabled = false;
            checkbox(ctrl, "Enable Master Link", true);
            slider(ctrl, "Reveal Progress (%)", cellRest(anim, kind));
            slider(ctrl, "Reveal Frames", kind === "FLASH" ? s.flashFrames : s.revealFrames);
            slider(ctrl, "Stagger Frames", s.staggerFrames);
            slider(ctrl, "Rank Count", order.count);
            slider(ctrl, "Random Timing (%)", s.randTime);
            slider(ctrl, "Random Seed", s.seed);
            checkbox(ctrl, "Auto Animate", s.auto);
            slider(ctrl, "Auto Start (s)", s.startAt);
            slider(ctrl, "Speed (%)", 100);
            if (kind === "FLASH") {
                slider(ctrl, "Flash Intensity (%)", s.flashIntensity);
            } else {
                slider(ctrl, "Easing", s.easing);
                slider(ctrl, "Step Count", 6);
                slider(ctrl, "Slide Distance (px)", Math.round(Math.max(cw, ch)));
                slider(ctrl, "Rotation Amount (deg)", 90);
            }
            for (i = 1; i <= comp.numLayers; i++) {
                var l = comp.layer(i), bits = l.comment.split("|");
                if (bits[2] === "CELL") {
                    rigCell(ctx, l, ctrl.name, parseInt(bits[3], 10) * s.cols + parseInt(bits[4], 10), anim, kind);
                }
            }
        }

        var pre = addPrecompLayer(ctx, comp, "GRID_" + kind + " [" + id + "]");
        if (kind !== "MATTE") addEffects(pre, s, ctx);
        if (kind === "FLASH") pre.blendingMode = BlendingMode.ADD;
        return pre;
    }

    /* ------------------------------------------------------------------ generation */

    function validate(s, host) {
        if (!s.outline && !s.cells && !s.matte && !s.flash) throw new Error("Enable at least one output.");
        if (s.gridW > host.width * 4 || s.gridH > host.height * 4) throw new Error("Grid dimensions are more than 4x the composition.");
        if (s.outline) {
            if (s.hLines + s.vLines === 0 && !s.border && !s.center && s.inset === 0) throw new Error("The outline has no lines.");
            if (s.inset > 0 && s.inset * 2 >= Math.min(s.gridW, s.gridH)) throw new Error("Inset is too large for the grid.");
        }
        if (s.cells || s.matte || s.flash) {
            if ((s.gridW - (s.cols - 1) * s.gap) / s.cols < 1 || (s.gridH - (s.rows - 1) * s.gap) / s.rows < 1) {
                throw new Error("The gap is too large for this grid.");
            }
        }
    }

    function cleanup(created) {
        var i;
        for (i = created.length - 1; i >= 0; i--) {
            try { created[i].remove(); } catch (e) {}
        }
    }

    function generate(s, host) {
        validate(s, host);
        var target = null;
        if (s.matte && host.selectedLayers.length === 1) target = host.selectedLayers[0];

        var ctx = { host: host, created: [], warnings: [], folder: null, exprError: "" };
        app.beginUndoGroup(SCRIPT_NAME + " Generate");
        try {
            var id = nextId();
            var matte = null;
            if (s.cells) buildCells(ctx, s, id, "CELLS");
            if (s.outline) buildOutline(ctx, s, id);
            if (s.flash) buildCells(ctx, s, id, "FLASH");
            if (s.matte) {
                matte = buildCells(ctx, s, id, "MATTE");
                var usable = target && (target instanceof AVLayer) && target.hasVideo && !target.nullLayer &&
                    !target.adjustmentLayer && !target.hasTrackMatte && !target.isTrackMatte;
                if (usable) {
                    matte.moveBefore(target);
                    target.trackMatteType = TrackMatteType.ALPHA;
                } else {
                    ctx.warnings.push("Matte was added hidden. Put it directly above your footage and set the footage to Alpha Matte. (Select one footage layer before generating to do this automatically.)");
                }
                matte.enabled = false;
            }
            if (ctx.exprError) ctx.warnings.push("AE reported an expression error: " + ctx.exprError);
            app.endUndoGroup();
            return { id: id, warnings: ctx.warnings };
        } catch (err) {
            cleanup(ctx.created);
            app.endUndoGroup();
            throw err;
        }
    }

    /* ------------------------------------------------------------------ controller tools */

    function tagOf(layer) {
        var b = String(layer.comment).split("|");
        return b[0] === TAG ? b : null;
    }

    function controllersIn(comp, id) {
        var out = [], i, b;
        for (i = 1; i <= comp.numLayers; i++) {
            b = tagOf(comp.layer(i));
            if (b && (b[2] === "LINECTRL" || b[2] === "CELLCTRL") && (!id || b[1] === id)) {
                out.push({ comp: comp, layer: comp.layer(i), tag: b });
            }
        }
        return out;
    }

    function findController() {
        var comp = app.project ? app.project.activeItem : null;
        if (!(comp instanceof CompItem)) throw new Error("Open a composition first.");
        var sel = comp.selectedLayers, found = [];
        if (sel.length === 1) {
            var b = tagOf(sel[0]);
            if (b) found = controllersIn(comp, b[1]);
            else if (sel[0] instanceof AVLayer && sel[0].source instanceof CompItem) found = controllersIn(sel[0].source);
        }
        if (found.length === 0) found = controllersIn(comp);
        if (found.length !== 1) {
            throw new Error("Select one grid controller, one of its lines, or its GRID_CELLS / GRID_MATTE / GRID_FLASH layer.");
        }
        return found[0];
    }

    function membersOf(found) {
        var out = [], i, b, role = found.tag[2] === "LINECTRL" ? "LINE" : "CELL";
        for (i = 1; i <= found.comp.numLayers; i++) {
            b = tagOf(found.comp.layer(i));
            if (b && b[1] === found.tag[1] && b[2] === role) out.push({ layer: found.comp.layer(i), tag: b });
        }
        return out;
    }

    function applySettings(s) {
        var f = findController(), c = f.layer, i;
        var ctx = { exprError: "" };
        app.beginUndoGroup(SCRIPT_NAME + " Apply");
        try {
            if (f.tag[2] === "LINECTRL") {
                if (f.tag[3] !== "1") throw new Error("This controller was generated without the Trim Paths rig.");
                setIfFree(c, "Line Pattern", s.pattern);
                setIfFree(c, "Animation Style", s.style);
                setIfFree(c, "Easing", s.easing);
                setIfFree(c, "Direction", s.direction);
                setIfFree(c, "Stagger (%)", s.stagger);
                setIfFree(c, "Randomization (%)", s.randomize);
                setIfFree(c, "Random Direction (%)", s.randDir);
                setIfFree(c, "Line Density (%)", s.density);
                setIfFree(c, "Random Seed", s.seed);
                setIfFree(c, "Line Repeats", s.repeats);
                setIfFree(c, "Trim Start (%)", s.trimStart);
                setIfFree(c, "Trim End (%)", s.trimEnd);
                setIfFree(c, "Trim Offset (deg)", s.trimOffset);
                setIfFree(c, "Duration (s)", s.duration);
                setIfFree(c, "Loops (0 = forever)", s.loops);
                setIfFree(c, "Auto Animate", s.auto ? 1 : 0);
                setIfFree(c, "Animation Progress (%)", s.progress < 0 ? restProgress(s.style) : s.progress);
            } else {
                var kind = f.tag[3], rows = parseInt(f.tag[4], 10), cols = parseInt(f.tag[5], 10);
                var order = makeOrder(rows, cols, s.order, s.seed, s.wave), ranks = [];
                for (i = 0; i < order.length; i++) ranks[order[i].r * cols + order[i].c] = order[i].rank;
                var anim = cellAnimFor(s.cellAnim, kind);
                if (anim === 0) anim = 1;
                var members = membersOf(f);
                for (i = 0; i < members.length; i++) {
                    var index = parseInt(members[i].tag[3], 10) * cols + parseInt(members[i].tag[4], 10);
                    setIfFree(members[i].layer, "Reveal Rank", ranks[index]);
                    rigCell(ctx, members[i].layer, c.name, index, anim, kind);
                }
                setIfFree(c, "Rank Count", order.count);
                setIfFree(c, "Random Seed", s.seed);
                setIfFree(c, "Random Timing (%)", s.randTime);
                setIfFree(c, "Stagger Frames", s.staggerFrames);
                setIfFree(c, "Reveal Frames", kind === "FLASH" ? s.flashFrames : s.revealFrames);
                setIfFree(c, "Auto Animate", s.auto ? 1 : 0);
                setIfFree(c, "Reveal Progress (%)", cellRest(anim, kind));
                if (kind === "FLASH") setIfFree(c, "Flash Intensity (%)", s.flashIntensity);
                else setIfFree(c, "Easing", s.easing);
            }
        } finally {
            app.endUndoGroup();
        }
        if (ctx.exprError) alert("AE reported an expression error:\n" + ctx.exprError);
    }

    function riggedProps(layer, role) {
        var out = [], p, k, list, i;
        if (role === "LINE") {
            p = lineProps(layer);
            for (k in p) if (p.hasOwnProperty(k)) out.push(p[k]);
            list = ["zSegment (computed)", "zOffset (computed)", "zLook (computed)"];
            for (i = 0; i < list.length; i++) {
                if (layer.property("ADBE Effect Parade").property(list[i])) out.push(ctl(layer, list[i]));
            }
        } else {
            p = cellProps(layer);
            for (k in p) if (p.hasOwnProperty(k)) out.push(p[k]);
        }
        return out;
    }

    function bake() {
        var f = findController(), members = membersOf(f), comp = f.comp;
        var fd = comp.frameDuration, t0 = comp.workAreaStart;
        var frames = Math.max(1, Math.round(comp.workAreaDuration / fd));
        if (members.length * frames > 6000 &&
                !confirm("Baking " + members.length + " layers over " + frames + " frames can take several minutes. Continue?")) return;
        var role = f.tag[2] === "LINECTRL" ? "LINE" : "CELL";
        app.beginUndoGroup(SCRIPT_NAME + " Bake");
        try {
            var i, j, k;
            for (i = 0; i < members.length; i++) {
                var props = riggedProps(members[i].layer, role), samples = [], times = [];
                for (k = 0; k < frames; k++) times.push(t0 + k * fd);
                // Sample everything on the layer before disabling anything.
                for (j = 0; j < props.length; j++) {
                    samples[j] = null;
                    if (!props[j].expressionEnabled || props[j].expression === "") continue;
                    samples[j] = [];
                    for (k = 0; k < frames; k++) samples[j].push(props[j].valueAtTime(times[k], false));
                }
                for (j = 0; j < props.length; j++) {
                    if (samples[j] === null) continue;
                    var changes = false, first = String(samples[j][0]);
                    for (k = 1; k < frames; k++) if (String(samples[j][k]) !== first) { changes = true; break; }
                    props[j].expressionEnabled = false;
                    while (props[j].numKeys > 0) props[j].removeKey(1);
                    if (changes) props[j].setValuesAtTimes(times, samples[j]);
                    else props[j].setValue(samples[j][0]);
                }
            }
        } finally {
            app.endUndoGroup();
        }
        alert("Baked the work area. Expressions are disabled, not deleted. Global position/scale/rotation still comes from the controller.");
    }

    function removeController() {
        var f = findController(), members = membersOf(f);
        var role = f.tag[2] === "LINECTRL" ? "LINE" : "CELL";
        if (!confirm("Remove " + f.layer.name + "?\nThe grid stays. Its expressions are removed; your own keyframes stay.")) return;
        app.beginUndoGroup(SCRIPT_NAME + " Remove Controller");
        try {
            var i, j;
            for (i = 0; i < members.length; i++) {
                var layer = members[i].layer;
                var props = riggedProps(layer, role);
                for (j = 0; j < props.length; j++) if (props[j].expression !== "") props[j].expression = "";
                var parade = layer.property("ADBE Effect Parade");
                for (j = parade.numProperties; j >= 1; j--) {
                    var n = parade.property(j).name;
                    if (n === "Link To Master" || n === "Line Delay (%)" || n === "Reverse Direction" ||
                            n === "Reveal Rank" || n.indexOf("(computed)") >= 0) {
                        parade.property(j).remove();
                        parade = layer.property("ADBE Effect Parade");
                    }
                }
                if (layer.parent === f.layer) layer.parent = null;
            }
            f.layer.remove();
        } finally {
            app.endUndoGroup();
        }
    }

    /* ------------------------------------------------------------------ user interface */

    function createUI(host) {
        var win = (host instanceof Panel) ? host : new Window("palette", SCRIPT_NAME, undefined, { resizeable: true });
        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 6;
        win.margins = 8;

        var tabs = win.add("tabbedpanel");
        tabs.alignChildren = ["fill", "top"];
        var ui = {};

        function tab(title) {
            var t = tabs.add("tab", undefined, title);
            t.orientation = "column";
            t.alignChildren = ["left", "top"];
            t.spacing = 3;
            t.margins = [10, 12, 10, 8];
            return t;
        }
        function row(parent) {
            var g = parent.add("group");
            g.spacing = 6;
            return g;
        }
        function field(parent, key, label, value) {
            var g = row(parent);
            var t = g.add("statictext", undefined, label);
            t.preferredSize.width = 130;
            ui[key] = g.add("edittext", undefined, String(value));
            ui[key].characters = 8;
        }
        function list(parent, key, label, items, sel) {
            var g = row(parent);
            var t = g.add("statictext", undefined, label);
            t.preferredSize.width = 130;
            var named = [], i;
            for (i = 0; i < items.length; i++) named.push((i + 1) + ". " + items[i]);
            ui[key] = g.add("dropdownlist", undefined, named);
            ui[key].preferredSize.width = 190;
            ui[key].selection = sel;
        }
        function check(parent, key, label, value) {
            ui[key] = parent.add("checkbox", undefined, label);
            ui[key].value = value;
        }

        var g = tab("Grid");
        field(g, "hLines", "Horizontal lines", 5);
        field(g, "vLines", "Vertical lines", 5);
        field(g, "hSpace", "H line spacing (0=auto)", 0);
        field(g, "vSpace", "V line spacing (0=auto)", 0);
        field(g, "rows", "Cell rows", 6);
        field(g, "cols", "Cell columns", 6);
        field(g, "gap", "Cell gap (px)", 8);
        field(g, "gridW", "Grid width (0=comp)", 0);
        field(g, "gridH", "Grid height (0=comp)", 0);
        field(g, "offX", "Offset X", 0);
        field(g, "offY", "Offset Y", 0);
        field(g, "uneven", "Uneven spacing (%)", 0);
        field(g, "inset", "Inset grid (px, 0=off)", 0);
        check(g, "border", "Outer border", true);
        check(g, "center", "Center lines", false);

        var a = tab("Look");
        field(a, "color", "Stroke color (hex)", "FFFFFF");
        var pick = a.add("button", undefined, "Pick color...");
        pick.onClick = function () {
            var v = $.colorPicker();
            if (v < 0) return;
            var h = v.toString(16);
            while (h.length < 6) h = "0" + h;
            ui.color.text = h.toUpperCase();
        };
        field(a, "strokeW", "Stroke width (px)", 4);
        field(a, "strokeOp", "Stroke opacity (%)", 100);
        list(a, "fillMode", "Cell fill", FILL_MODES, 0);
        field(a, "cellOp", "Cell opacity (%)", 100);
        check(a, "cellBorders", "Individual cell borders", false);
        check(a, "invert", "Invert cell colors", false);
        field(a, "randWidth", "Random stroke width %", 0);
        field(a, "randScale", "Random cell scale %", 0);
        field(a, "randRot", "Random rotation (deg)", 0);
        field(a, "randOp", "Random opacity %", 0);
        check(a, "glow", "Glow", false);
        field(a, "dirBlur", "Directional blur", 0);
        field(a, "boxBlur", "Fast box blur", 0);
        field(a, "exposure", "Exposure (stops)", 0);
        field(a, "posterize", "Posterize time (fps)", 0);
        field(a, "turb", "Turbulent displace", 0);

        var l = tab("Lines");
        list(l, "pattern", "Line pattern", LINE_PATTERNS, 0);
        list(l, "style", "Animation style", LINE_STYLES, 0);
        list(l, "easing", "Easing", EASINGS, 0);
        list(l, "direction", "Direction", DIRECTIONS, 0);
        field(l, "progress", "Master progress (or auto)", "auto");
        field(l, "trimStart", "Start (%)", 0);
        field(l, "trimEnd", "End (%)", 100);
        field(l, "trimOffset", "Trim offset (deg)", 0);
        field(l, "stagger", "Stagger (%)", 70);
        field(l, "duration", "Duration (s)", 1);
        field(l, "repeats", "Line repeats", 2);
        field(l, "loops", "Loops (0=forever)", 1);
        field(l, "randomize", "Random timing (%)", 0);
        field(l, "randDir", "Random direction (%)", 0);
        field(l, "density", "Line density (%)", 100);

        var c = tab("Cells");
        list(c, "order", "Reveal order", ORDER_NAMES, 0);
        list(c, "cellAnim", "Cell animation", CELL_ANIMS, 1);
        check(c, "wave", "Wave mode (tied cells together)", false);
        field(c, "revealFrames", "Reveal (frames)", 5);
        field(c, "staggerFrames", "Stagger (frames)", 2);
        field(c, "randTime", "Random reveal timing %", 0);
        field(c, "flashFrames", "Flash duration (frames)", 3);
        field(c, "flashIntensity", "Flash intensity (%)", 100);

        var o = tab("Output");
        check(o, "outline", "Grid outline (one layer per line)", true);
        check(o, "cells", "Grid cells", false);
        check(o, "matte", "Grid matte", false);
        check(o, "flash", "White flash", false);
        check(o, "outlinePrecomp", "Outline in its own precomp", false);
        check(o, "controller", "Generate master controllers", true);
        check(o, "rig", "Trim Paths animation rig", true);
        check(o, "link", "Enable expression linking", true);
        check(o, "individual", "Per-line delay / reverse controls", true);
        check(o, "auto", "Auto animate (off = static)", false);
        check(o, "atTime", "Auto starts at current time", true);
        field(o, "seed", "Random seed", 1);

        tabs.selection = 0;

        function readSettings(comp) {
            var s = {};
            function n(key, label, lo, hi, whole) { s[key] = num(ui[key], label, lo, hi, whole); }
            n("hLines", "Horizontal lines", 0, 60, true);
            n("vLines", "Vertical lines", 0, 60, true);
            n("hSpace", "H line spacing", 0, 30000, false);
            n("vSpace", "V line spacing", 0, 30000, false);
            n("rows", "Cell rows", 1, 30, true);
            n("cols", "Cell columns", 1, 30, true);
            n("gap", "Gap", 0, 500, false);
            n("gridW", "Grid width", 0, 30000, false);
            n("gridH", "Grid height", 0, 30000, false);
            n("offX", "Offset X", -30000, 30000, false);
            n("offY", "Offset Y", -30000, 30000, false);
            n("uneven", "Uneven spacing", 0, 90, false);
            n("inset", "Inset", 0, 15000, false);
            n("strokeW", "Stroke width", 0.1, 1000, false);
            n("strokeOp", "Stroke opacity", 0, 100, false);
            n("cellOp", "Cell opacity", 0, 100, false);
            n("randWidth", "Random stroke width", 0, 100, false);
            n("randScale", "Random cell scale", 0, 100, false);
            n("randRot", "Random rotation", 0, 360, false);
            n("randOp", "Random opacity", 0, 100, false);
            n("dirBlur", "Directional blur", 0, 1000, false);
            n("boxBlur", "Fast box blur", 0, 500, false);
            n("exposure", "Exposure", -20, 20, false);
            n("posterize", "Posterize time", 0, 99, false);
            n("turb", "Turbulent displace", 0, 1000, false);
            n("trimStart", "Start %", 0, 100, false);
            n("trimEnd", "End %", 0, 100, false);
            n("trimOffset", "Trim offset", -36000, 36000, false);
            n("stagger", "Line stagger", 0, 100, false);
            n("duration", "Duration", 0.01, 600, false);
            n("repeats", "Line repeats", 1, 50, true);
            n("loops", "Loops", 0, 1000, true);
            n("randomize", "Random timing", 0, 100, false);
            n("randDir", "Random direction", 0, 100, false);
            n("density", "Line density", 0, 100, false);
            n("revealFrames", "Reveal frames", 1, 300, true);
            n("staggerFrames", "Stagger frames", 0, 300, false);
            n("randTime", "Random reveal timing", 0, 100, false);
            n("flashFrames", "Flash duration", 2, 300, true);
            n("flashIntensity", "Flash intensity", 0, 100, false);
            n("seed", "Random seed", 1, 2147483647, true);
            s.progress = /^\s*auto\s*$/i.test(ui.progress.text) ? -1 : num(ui.progress, "Master progress", 0, 100, false);
            s.color = parseHex(ui.color.text);

            var flags = ["border", "center", "cellBorders", "invert", "glow", "wave", "outline", "cells", "matte",
                "flash", "outlinePrecomp", "controller", "rig", "link", "individual", "auto"];
            var i;
            for (i = 0; i < flags.length; i++) s[flags[i]] = ui[flags[i]].value;
            s.pattern = ui.pattern.selection.index + 1;
            s.style = ui.style.selection.index + 1;
            s.easing = ui.easing.selection.index + 1;
            s.direction = ui.direction.selection.index + 1;
            s.fillMode = ui.fillMode.selection.index;
            s.order = ORDER_NAMES[ui.order.selection.index];
            s.cellAnim = ui.cellAnim.selection.index;
            if (comp) {
                if (s.gridW === 0) s.gridW = comp.width;
                if (s.gridH === 0) s.gridH = comp.height;
                s.startAt = ui.atTime.value ? comp.time : 0;
            }
            return s;
        }

        function guarded(fn) {
            return function () {
                try { fn(); }
                catch (err) { alert(SCRIPT_NAME + ":\n" + err.message + (err.line ? "\n(line " + err.line + ")" : "")); }
            };
        }

        /* ---- Live Graphical Preview (Step 15) ---- */

        var pState = {
            zoom: 1.0,
            progress: 100,
            showGrid: true,
            showFills: true,
            showOutlines: true,
            showCompBounds: true,
            showSafeAreas: false,
            lastSettings: null,
            lastCompW: 1920,
            lastCompH: 1080,
            lastHasComp: false,
            warning: "",
            lineKey: "",
            lines: [],
            cellKey: "",
            order: [],
            orderCount: 1,
            byIndex: [],
            updating: false
        };

        var pPanel = win.add("panel", undefined, "Live Preview");
        pPanel.orientation = "column";
        pPanel.alignChildren = ["fill", "top"];
        pPanel.alignment = ["fill", "fill"];
        pPanel.spacing = 4;
        pPanel.margins = [8, 12, 8, 8];

        var pZoomRow = pPanel.add("group");
        pZoomRow.orientation = "row";
        pZoomRow.alignChildren = ["left", "center"];
        pZoomRow.spacing = 4;
        var zoomOutBtn = pZoomRow.add("button", undefined, "-");
        zoomOutBtn.preferredSize = [28, 22];
        var zoomInBtn = pZoomRow.add("button", undefined, "+");
        zoomInBtn.preferredSize = [28, 22];
        var fitBtn = pZoomRow.add("button", undefined, "Fit");
        fitBtn.preferredSize = [42, 22];
        var resetBtn = pZoomRow.add("button", undefined, "Reset");
        resetBtn.preferredSize = [50, 22];
        var zoomLbl = pZoomRow.add("statictext", undefined, "100%");
        zoomLbl.characters = 6;

        var pTogRow = pPanel.add("group");
        pTogRow.orientation = "row";
        pTogRow.alignChildren = ["left", "center"];
        pTogRow.spacing = 8;
        var togGrid = pTogRow.add("checkbox", undefined, "Grid");
        togGrid.value = true;
        var togFills = pTogRow.add("checkbox", undefined, "Fills");
        togFills.value = true;
        var togOutlines = pTogRow.add("checkbox", undefined, "Outlines");
        togOutlines.value = true;
        var togBounds = pTogRow.add("checkbox", undefined, "Comp");
        togBounds.value = true;
        var togSafe = pTogRow.add("checkbox", undefined, "Safe Areas");
        togSafe.value = false;

        var canvas = pPanel.add("group");
        canvas.alignment = ["fill", "fill"];
        canvas.preferredSize = [320, 200];
        canvas.minimumSize = [200, 130];

        var pProgRow = pPanel.add("group");
        pProgRow.orientation = "row";
        pProgRow.alignChildren = ["left", "center"];
        pProgRow.spacing = 6;
        var pProgTitle = pProgRow.add("statictext", undefined, "Preview");
        pProgTitle.preferredSize.width = 48;
        var pSlider = pProgRow.add("slider", undefined, 100, 0, 100);
        pSlider.alignment = ["fill", "center"];
        pSlider.preferredSize.width = 180;
        var pProgVal = pProgRow.add("statictext", undefined, "100%");
        pProgVal.characters = 5;

        var pStatus = pPanel.add("statictext", undefined, "");
        pStatus.alignment = ["fill", "bottom"];
        pStatus.characters = 44;

        var pFont = null;
        try { pFont = ScriptUI.newFont("Arial", "REGULAR", 10); } catch (eFont) { pFont = null; }

        function updatePreviewCache(s, compW, compH) {
            var lKey = [s.hLines, s.vLines, s.hSpace, s.vSpace, s.gridW, s.gridH, s.uneven, s.seed, s.strokeW, s.border ? 1 : 0, s.center ? 1 : 0, s.inset].join("|");
            if (lKey !== pState.lineKey) {
                var lines = makeLines(s), i;
                makePatternTables(lines);
                for (i = 0; i < lines.length; i++) lines[i].index = i;
                pState.lines = lines;
                pState.lineKey = lKey;
            }
            var cKey = [s.rows, s.cols, s.order, s.seed, s.wave ? 1 : 0].join("|");
            if (cKey !== pState.cellKey) {
                var order = makeOrder(s.rows, s.cols, s.order, s.seed, s.wave);
                var byIdx = [], j;
                for (j = 0; j < order.length; j++) byIdx[order[j].r * s.cols + order[j].c] = order[j];
                pState.order = order;
                pState.orderCount = order.count;
                pState.byIndex = byIdx;
                pState.cellKey = cKey;
            }
        }

        function refreshStatusText() {
            if (pState.warning) {
                pStatus.text = "Warning: " + pState.warning;
                return;
            }
            var s = pState.lastSettings;
            if (!s) { pStatus.text = ""; return; }
            var geom = cellGeometry(s, pState.lastCompW, pState.lastCompH);
            var tag = pState.lastHasComp ? "" : " (default)";
            pStatus.text = Math.round(pState.lastCompW) + "x" + Math.round(pState.lastCompH) + tag +
                " | " + s.rows + "x" + s.cols + " (" + Math.round(geom.cw) + "x" + Math.round(geom.ch) + "px)" +
                " | " + pState.lines.length + " lines";
        }

        function requestDraw() {
            try { canvas.notify("onDraw"); } catch (eDraw) {}
        }

        function refreshPreviewData() {
            if (pState.updating) return;
            pState.updating = true;
            try {
                var dims = getActiveCompDims();
                var s = readSettings(dims.comp);
                if (!dims.comp) {
                    if (s.gridW === 0) s.gridW = dims.w;
                    if (s.gridH === 0) s.gridH = dims.h;
                    s.startAt = 0;
                }
                var warn = validatePreview(s, dims.w, dims.h);
                if (warn) {
                    pState.warning = warn;
                } else {
                    pState.warning = "";
                    pState.lastSettings = s;
                    pState.lastCompW = dims.w;
                    pState.lastCompH = dims.h;
                    pState.lastHasComp = dims.hasComp;
                    updatePreviewCache(s, dims.w, dims.h);
                }
            } catch (err) {
                pState.warning = err.message;
            }
            pState.updating = false;
            refreshStatusText();
            requestDraw();
        }

        canvas.onDraw = function () {
            var g = this.graphics;
            var cwPx = (this.size && this.size[0]) ? this.size[0] : 0;
            var chPx = (this.size && this.size[1]) ? this.size[1] : 0;
            if (cwPx < 4 || chPx < 4) return;

            // Background
            var bgBrush = g.newBrush(g.BrushType.SOLID_COLOR, [0.11, 0.11, 0.13, 1]);
            g.newPath();
            g.rectPath(0, 0, cwPx, chPx);
            g.fillPath(bgBrush);

            var s = pState.lastSettings;
            if (!s) return;

            var compW = pState.lastCompW, compH = pState.lastCompH;
            var gx0 = compW / 2 + s.offX - s.gridW / 2;
            var gy0 = compH / 2 + s.offY - s.gridH / 2;
            var minX = Math.min(0, gx0), minY = Math.min(0, gy0);
            var maxX = Math.max(compW, gx0 + s.gridW), maxY = Math.max(compH, gy0 + s.gridH);
            var spanW = Math.max(1, maxX - minX), spanH = Math.max(1, maxY - minY);
            var centerWX = (minX + maxX) / 2, centerWY = (minY + maxY) / 2;
            var padPx = 12;
            var fitScale = Math.min((cwPx - padPx * 2) / spanW, (chPx - padPx * 2) / spanH);
            if (fitScale <= 0) fitScale = 0.05;
            var scale = fitScale * pState.zoom;

            function tx(wx) { return cwPx / 2 + (wx - centerWX) * scale; }
            function ty(wy) { return chPx / 2 + (wy - centerWY) * scale; }

            // Comp viewport background & bounds
            var cLeft = tx(0), cTop = ty(0), cW = compW * scale, cH = compH * scale;
            if (pState.showCompBounds) {
                var compBrush = g.newBrush(g.BrushType.SOLID_COLOR, [0.05, 0.05, 0.06, 1]);
                g.newPath();
                g.rectPath(cLeft, cTop, cW, cH);
                g.fillPath(compBrush);
            }

            // Optional safe-area guides (90% action safe, 80% title safe)
            if (pState.showSafeAreas) {
                var safePen = g.newPen(g.PenType.SOLID_COLOR, [0.22, 0.62, 0.78, 0.55], 1);
                g.newPath();
                g.rectPath(tx(compW * 0.05), ty(compH * 0.05), compW * 0.9 * scale, compH * 0.9 * scale);
                g.strokePath(safePen);
                g.newPath();
                g.rectPath(tx(compW * 0.1), ty(compH * 0.1), compW * 0.8 * scale, compH * 0.8 * scale);
                g.strokePath(safePen);
                var ccx = tx(compW / 2), ccy = ty(compH / 2);
                strokeLineSeg(g, safePen, ccx - 6, ccy, ccx + 6, ccy);
                strokeLineSeg(g, safePen, ccx, ccy - 6, ccx, ccy + 6);
            }

            var prog = clamp(pState.progress / 100, 0, 1);
            var geom = cellGeometry(s, compW, compH);
            var hasCellMode = s.cells || s.matte || s.flash;
            var previewKind = s.cells ? "CELLS" : (s.flash ? "FLASH" : (s.matte ? "MATTE" : "CELLS"));

            // Draw cells
            if (pState.showGrid && (pState.showFills || s.cellBorders || s.fillMode === 3)) {
                var i, cell, totalCells = pState.byIndex.length;
                var outlineOnly = (s.fillMode === 3) && s.cells;
                var strokeCol = s.invert ? [1 - s.color[0], 1 - s.color[1], 1 - s.color[2]] : s.color;
                var brushCache = {};
                var borderPenCache = {};
                var baseCellAlpha = s.cells ? 1 : (s.matte ? 0.5 : (s.flash ? 0.85 : 0.28));

                function getFillBrush(isWhite, alpha) {
                    var aq = Math.round(clamp(alpha, 0, 1) * 20);
                    if (aq <= 0) return null;
                    var key = (isWhite ? "W" : "B") + aq;
                    if (!brushCache[key]) {
                        var v = isWhite ? 1 : 0;
                        brushCache[key] = g.newBrush(g.BrushType.SOLID_COLOR, [v, v, v, aq / 20]);
                    }
                    return brushCache[key];
                }

                function getBorderPen(widthPx, alpha) {
                    var wq = Math.max(1, Math.round(widthPx));
                    var aq = Math.round(clamp(alpha, 0, 1) * 10);
                    if (aq <= 0) return null;
                    var key = wq + "_" + aq;
                    if (!borderPenCache[key]) {
                        borderPenCache[key] = g.newPen(g.PenType.SOLID_COLOR, [strokeCol[0], strokeCol[1], strokeCol[2], aq / 10], wq);
                    }
                    return borderPenCache[key];
                }

                for (i = 0; i < totalCells; i++) {
                    cell = pState.byIndex[i];
                    if (!cell) continue;
                    var st = evalCellState(cell, i, pState.orderCount, s, geom, prog, previewKind);
                    var rScale = (hasCellMode && previewKind === "CELLS") ? (1 - hashRand(s.seed, 1100 + i) * s.randScale / 100) : 1;
                    var rRot = (hasCellMode && previewKind === "CELLS") ? ((hashRand(s.seed, 1300 + i) - 0.5) * 2 * s.randRot) : 0;
                    var rOp = (hasCellMode && previewKind === "CELLS") ? ((s.cellOp / 100) * (1 - hashRand(s.seed, 1500 + i) * s.randOp / 100)) : 1;

                    var alpha = st.op * rOp * baseCellAlpha;
                    var wWorld = geom.cw * st.sx * rScale;
                    var hWorld = geom.ch * st.sy * rScale;
                    if (alpha <= 0.01 || wWorld * scale < 0.4 || hWorld * scale < 0.4) continue;

                    var cellCX = tx(geom.x0 + geom.cw / 2 + cell.c * (geom.cw + s.gap) + st.dx);
                    var cellCY = ty(geom.y0 + geom.ch / 2 + cell.r * (geom.ch + s.gap) + st.dy);
                    var cellW = wWorld * scale;
                    var cellH = hWorld * scale;
                    var rot = st.rz + rRot;

                    var isWhite = true;
                    if (previewKind === "CELLS") {
                        if (s.fillMode === 1) isWhite = false;
                        if (s.fillMode === 2) isWhite = ((cell.r + cell.c) % 2 === 0);
                        if (s.invert) isWhite = !isWhite;
                    }

                    buildRectPath(g, cellCX, cellCY, cellW, cellH, rot);
                    if (pState.showFills && !outlineOnly) {
                        var fb = getFillBrush(isWhite, alpha);
                        if (fb) g.fillPath(fb);
                    }
                    if (pState.showOutlines && s.cells && (s.cellBorders || outlineOnly)) {
                        var bw = s.strokeW * (1 + (hashRand(s.seed, 800 + i) - 0.5) * 2 * s.randWidth / 100);
                        var bp = getBorderPen(Math.max(1, bw * scale), (s.strokeOp / 100) * st.op * rOp);
                        if (bp) g.strokePath(bp);
                    }
                }
            }

            // Draw outline grid lines
            if (pState.showGrid && pState.showOutlines && s.outline && pState.lines.length > 0) {
                var li, line, totalLines = pState.lines.length;
                var lcx = compW / 2 + s.offX, lcy = compH / 2 + s.offY;
                var linePenCache = {};

                function getLinePen(wPx, alpha) {
                    var wq = Math.max(1, Math.round(wPx));
                    var aq = Math.round(clamp(alpha, 0, 1) * 10);
                    if (aq <= 0) return null;
                    var key = wq + "_" + aq;
                    if (!linePenCache[key]) {
                        linePenCache[key] = g.newPen(g.PenType.SOLID_COLOR, [s.color[0], s.color[1], s.color[2], aq / 10], wq);
                    }
                    return linePenCache[key];
                }

                for (li = 0; li < totalLines; li++) {
                    line = pState.lines[li];
                    var ls = evalLineState(line, li, totalLines, s, prog);
                    if (!ls.visible) continue;
                    var lw = s.strokeW * (1 + (hashRand(s.seed, 700 + li) - 0.5) * 2 * s.randWidth / 100);
                    lw = Math.max(0.1, lw) * ls.wm;
                    var lAlpha = (s.strokeOp / 100) * ls.om;
                    var pen = getLinePen(Math.max(1, lw * scale), lAlpha);
                    if (!pen) continue;

                    var sStart = ls.a + ls.off;
                    var sEnd = ls.b + ls.off;
                    var segs = [];
                    if (ls.b - ls.a >= 0.999) {
                        segs.push([0, 1]);
                    } else {
                        var w0 = sStart % 1;
                        if (w0 < 0) w0 += 1;
                        var wLen = sEnd - sStart;
                        if (w0 + wLen <= 1.0001) {
                            segs.push([w0, Math.min(1, w0 + wLen)]);
                        } else {
                            segs.push([w0, 1]);
                            segs.push([0, w0 + wLen - 1]);
                        }
                    }

                    var si, halfLen = line.len / 2;
                    for (si = 0; si < segs.length; si++) {
                        var f0 = segs[si][0], f1 = segs[si][1];
                        if (line.o === "H") {
                            var wy = lcy + line.off;
                            strokeLineSeg(g, pen, tx(lcx - halfLen + line.len * f0), ty(wy), tx(lcx - halfLen + line.len * f1), ty(wy));
                        } else {
                            var wx = lcx + line.off;
                            strokeLineSeg(g, pen, tx(wx), ty(lcy - halfLen + line.len * f0), tx(wx), ty(lcy - halfLen + line.len * f1));
                        }
                    }
                }
            }

            // Comp bounds outline drawn on top for clarity
            if (pState.showCompBounds) {
                var bPen = g.newPen(g.PenType.SOLID_COLOR, [0.45, 0.45, 0.5, 0.85], 1);
                g.newPath();
                g.rectPath(cLeft, cTop, cW, cH);
                g.strokePath(bPen);
            }

            // Canvas warning overlay when input is invalid
            if (pState.warning) {
                var wBrush = g.newBrush(g.BrushType.SOLID_COLOR, [0.55, 0.12, 0.12, 0.9]);
                g.newPath();
                g.rectPath(0, 0, cwPx, 20);
                g.fillPath(wBrush);
                var wPen = g.newPen(g.PenType.SOLID_COLOR, [1, 0.92, 0.92, 1], 1);
                try {
                    if (pFont) g.drawString("Last valid preview - " + pState.warning, wPen, 6, 4, pFont);
                    else g.drawString("Last valid preview - " + pState.warning, wPen, 6, 4);
                } catch (eStr) {}
            }
        };

        // Preview toolbar handlers
        function setZoom(z) {
            pState.zoom = clamp(z, 0.15, 8.0);
            zoomLbl.text = Math.round(pState.zoom * 100) + "%";
            requestDraw();
        }
        zoomInBtn.onClick = function () { setZoom(pState.zoom * 1.25); };
        zoomOutBtn.onClick = function () { setZoom(pState.zoom / 1.25); };
        fitBtn.onClick = function () { setZoom(1.0); };
        resetBtn.onClick = function () { setZoom(1.0); };

        togGrid.onClick = function () { pState.showGrid = this.value; requestDraw(); };
        togFills.onClick = function () { pState.showFills = this.value; requestDraw(); };
        togOutlines.onClick = function () { pState.showOutlines = this.value; requestDraw(); };
        togBounds.onClick = function () { pState.showCompBounds = this.value; requestDraw(); };
        togSafe.onClick = function () { pState.showSafeAreas = this.value; requestDraw(); };

        function onProgressSlide() {
            var v = Math.round(pSlider.value);
            pState.progress = v;
            pProgVal.text = v + "%";
            requestDraw();
        }
        pSlider.onChanging = onProgressSlide;
        pSlider.onChange = onProgressSlide;

        // Wire live preview updates to every relevant UI control
        var origPickClick = pick.onClick;
        pick.onClick = function () {
            origPickClick();
            refreshPreviewData();
        };

        var uiKey;
        for (uiKey in ui) {
            if (!ui.hasOwnProperty(uiKey)) continue;
            var ctrl = ui[uiKey];
            if (!ctrl) continue;
            if (ctrl.type === "edittext") {
                ctrl.onChanging = refreshPreviewData;
                ctrl.onChange = refreshPreviewData;
            } else if (ctrl.type === "dropdownlist") {
                ctrl.onChange = refreshPreviewData;
            } else if (ctrl.type === "checkbox") {
                ctrl.onClick = refreshPreviewData;
            }
        }

        var gen = win.add("button", undefined, "Generate All Enabled Outputs");
        gen.onClick = guarded(function () {
            var comp = app.project ? app.project.activeItem : null;
            if (!(comp instanceof CompItem)) throw new Error("Open or select a composition first.");
            var result = generate(readSettings(comp), comp);
            if (result.warnings.length) alert("Created " + result.id + ".\n\n- " + result.warnings.join("\n- "));
        });
        var tools = win.add("group");
        tools.alignChildren = ["fill", "center"];
        var applyBtn = tools.add("button", undefined, "Apply to Controller");
        var bakeBtn = tools.add("button", undefined, "Bake Keys");
        var removeBtn = tools.add("button", undefined, "Remove Controller");
        applyBtn.onClick = guarded(function () { applySettings(readSettings(null)); });
        bakeBtn.onClick = guarded(bake);
        removeBtn.onClick = guarded(removeController);

        win.onResizing = win.onResize = function () {
            this.layout.resize();
            requestDraw();
        };

        // Initial preview populate (delayed draw happens after layout())
        refreshPreviewData();
        return win;
    }

    var panel = createUI(thisObj);
    panel.layout.layout(true);
    if (panel instanceof Window) {
        panel.center();
        panel.show();
    }
})(this);