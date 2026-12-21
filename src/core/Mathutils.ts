/**
 * Mathematical and optical utility functions
 *
 * Contains calculations for:
 * - Physics-based glass refraction using Snell's law
 * - 2D displacement maps for realistic glass edges
 * - Specular (shininess) highlights for glass reflection
 * - Image processing for mask-based effects
 * - CSS variable parsing and image loading
 *
 * These utilities handle all the optics calculations needed for the glass effects.
 */
export class MathUtils {
    /**
     * Clamp a value between min and max bounds
     * @param v Value to clamp
     * @param lo Lower bound (inclusive)
     * @param hi Upper bound (inclusive)
     * @return Clamped value
     */
    public static clamp(v: number, lo: number, hi: number): number {
        return Math.min(Math.max(v, lo), hi);
    }

    /**
     * Calculate a smooth surface profile curve
     * Used to shape the glass curvature from flat edges toward the interior.
     * @param x Input from 0 to 1
     * @param curvature Super-ellipse exponent (2 = circular dome, 4 = architectural bevel)
     * @return Smoothly curved value from 0 to 1
     */
    public static surfaceProfile(x: number, curvature = 4): number {
        const p = Math.max(1.2, curvature);
        return Math.pow(1 - Math.pow(1 - this.clamp(x, 0, 1), p), 1 / p);
    }

    /**
     * Retrieve a CSS custom property (--variable) value from an element
     * @param el Element to get the property from
     * @param prop CSS property name (e.g., '--lg-max-tilt')
     * @param fallback Default value if property not found or invalid
     * @return Parsed number value or fallback
     */
    public static getCssVar(
        el: HTMLElement,
        prop: string,
        fallback: number | boolean
    ): any {
        const val = getComputedStyle(el).getPropertyValue(prop).trim();
        return val !== "" ? parseFloat(val) : fallback;
    }

    /**
     * Intelligently parses border-radius to handle px, %, and massive capsule radii
     * ensuring math doesn't break for circles and pills.
     * @param el Element with border-radius style
     * @param width Element width in pixels
     * @param height Element height in pixels
     * @return Effective radius in pixels
     */
    public static parseRadius(
        el: HTMLElement,
        width: number,
        height: number
    ): number {
        const computed = getComputedStyle(el).borderRadius;
        const raw = computed || el.style.borderRadius || "";
        const parsed = parseFloat(raw);
        let r = Number.isNaN(parsed) ? 26 : parsed;
        if (raw.includes("%")) {
            r = (r / 100) * Math.min(width, height);
        }
        return Math.max(0, Math.min(r, Math.min(width, height) / 2));
    }

    /**
     * Load an image with CORS support for cross-origin images
     * @param src Image URL (http/https URLs get CORS enabled)
     * @return Promise resolving to the loaded HTMLImageElement
     */
    public static loadImage(src: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            if (src.startsWith("http")) img.crossOrigin = "Anonymous";
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
    }

    /**
     * Exact 1D Felzenszwalb-Huttenlocher squared Euclidean distance transform pass.
     */
    private static edt1D(
        f: Float32Array,
        out: Float32Array,
        n: number,
        v: Int32Array,
        z: Float32Array
    ): void {
        const INF = 1e12;
        let k = 0;
        v[0] = 0;
        z[0] = -INF;
        z[1] = INF;

        for (let q = 1; q < n; q++) {
            const fq = f[q] + q * q;
            let vk = v[k];
            let s = (fq - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
            while (k > 0 && s <= z[k]) {
                k--;
                vk = v[k];
                s = (fq - (f[vk] + vk * vk)) / (2 * q - 2 * vk);
            }
            k++;
            v[k] = q;
            z[k] = s;
            z[k + 1] = INF;
        }

        k = 0;
        for (let q = 0; q < n; q++) {
            while (z[k + 1] < q) k++;
            const dx = q - v[k];
            out[q] = dx * dx + f[v[k]];
        }
    }

    /**
     * Compute a 2D Euclidean distance field (in px from mask boundary) from an RGBA pixel buffer.
     */
    public static computeAlphaDistanceField(
        srcData: Uint8ClampedArray,
        W: number,
        H: number
    ): Float32Array {
        const INF = 1e12;
        const size = W * H;
        const dist = new Float32Array(size);

        for (let i = 0; i < size; i++) {
            const a = srcData[i * 4 + 3];
            dist[i] = a >= 128 ? INF : 0;
        }

        const maxDim = Math.max(W, H);
        const f = new Float32Array(maxDim);
        const out = new Float32Array(maxDim);
        const v = new Int32Array(maxDim);
        const z = new Float32Array(maxDim + 1);

        // Pass 1: columns
        for (let x = 0; x < W; x++) {
            for (let y = 0; y < H; y++) {
                f[y] = dist[y * W + x];
            }
            this.edt1D(f, out, H, v, z);
            for (let y = 0; y < H; y++) {
                dist[y * W + x] = out[y];
            }
        }

        // Pass 2: rows
        for (let y = 0; y < H; y++) {
            const rowOff = y * W;
            for (let x = 0; x < W; x++) {
                f[x] = dist[rowOff + x];
            }
            this.edt1D(f, out, W, v, z);
            for (let x = 0; x < W; x++) {
                const rawDist = Math.sqrt(out[x]);
                const borderDist = Math.min(
                    x + 0.5,
                    W - x - 0.5,
                    y + 0.5,
                    H - y - 0.5
                );
                const a = srcData[(rowOff + x) * 4 + 3];
                const subPixelBias = a > 0 && a < 255 ? (a / 255 - 0.5) * 0.65 : 0;
                dist[rowOff + x] = Math.max(0, Math.min(rawDist, borderDist) + subPixelBias);
            }
        }

        return dist;
    }

    private static drawMaskContained(
        ctx: CanvasRenderingContext2D,
        maskImg: HTMLImageElement,
        W: number,
        H: number
    ): void {
        const natW = maskImg.naturalWidth || maskImg.width || W;
        const natH = maskImg.naturalHeight || maskImg.height || H;
        const scale = Math.min(W / Math.max(1, natW), H / Math.max(1, natH));
        const drawW = natW * scale;
        const drawH = natH * scale;
        const dx = (W - drawW) * 0.5;
        const dy = (H - drawH) * 0.5;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(maskImg, dx, dy, drawW, drawH);
    }

    /**
     * Calculate displacement map from a mask image's alpha channel using a true 2D
     * Euclidean Distance Field (EDT), giving custom shapes full `bezelWidth` dome
     * refraction instead of a 1-pixel edge fringe.
     */
    public static calculateDisplacementFromAlpha(
        maskImg: HTMLImageElement,
        W: number,
        H: number,
        bw: number,
        maxD: number,
        profile?: Float32Array
    ): ImageData {
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return new ImageData(W, H);

        this.drawMaskContained(ctx, maskImg, W, H);
        const srcData = ctx.getImageData(0, 0, W, H).data;
        const outImg = new ImageData(W, H);
        new Uint32Array(outImg.data.buffer).fill(0xff808080);

        const distField = this.computeAlphaDistanceField(srcData, W, H);
        const safeBw = Math.max(1, bw || 24);
        const safeMaxD = maxD || 1;
        const outData = outImg.data;

        for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
                const pIdx = y * W + x;
                const alpha = srcData[pIdx * 4 + 3];
                if (alpha === 0) continue;

                const edgeDist = distField[pIdx];
                if (edgeDist > safeBw) continue;

                const gx = distField[pIdx + 1] - distField[pIdx - 1];
                const gy = distField[pIdx + W] - distField[pIdx - W];
                const gLen = Math.hypot(gx, gy);
                if (gLen < 1e-5) continue;

                const inx = gx / gLen;
                const iny = gy / gLen;
                const op = alpha / 255;

                const dVal = profile
                    ? this.sampleProfile(profile, edgeDist, safeBw)
                    : safeMaxD * (1 - edgeDist / safeBw);

                this.writeDispPixel(outData, pIdx * 4, inx, iny, dVal, safeMaxD, op, x, y);
            }
        }
        return outImg;
    }

    /**
     * Calculate rim specular highlight (or directional normal basis) for a custom alpha mask.
     */
    public static calculateAlphaMaskSpecularHighlight(
        maskImg: HTMLImageElement,
        W: number,
        H: number,
        directionalBasis = false
    ): ImageData {
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return new ImageData(W, H);

        this.drawMaskContained(ctx, maskImg, W, H);
        const srcData = ctx.getImageData(0, 0, W, H).data;
        const outImg = new ImageData(W, H);
        const outData = outImg.data;
        const distField = this.computeAlphaDistanceField(srcData, W, H);
        const rimWidth = Math.max(3, Math.min(11, Math.min(W, H) * 0.12));

        for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
                const pIdx = y * W + x;
                const alpha = srcData[pIdx * 4 + 3];
                if (alpha === 0) continue;

                const edgeDist = distField[pIdx];
                if (edgeDist > rimWidth) continue;

                const gx = distField[pIdx + 1] - distField[pIdx - 1];
                const gy = distField[pIdx + W] - distField[pIdx - W];
                const gLen = Math.hypot(gx, gy);
                if (gLen < 1e-5) continue;

                const onx = -gx / gLen;
                const ony = -gy / gLen;
                const op = alpha / 255;

                this.writeSpecularPixel(
                    outData,
                    pIdx * 4,
                    onx,
                    ony,
                    edgeDist,
                    rimWidth,
                    op,
                    1,
                    directionalBasis
                );
            }
        }
        return outImg;
    }

    /**
     * Resolve the nearest visible ancestor background (color/image/gradient)
     * for clone-world rendering on non-Chromium browsers.
     */
    public static resolveBackdropBackground(el: HTMLElement): string {
        let curr: HTMLElement | null = el.parentElement;
        while (curr) {
            const cs = getComputedStyle(curr);
            const hasImage = cs.backgroundImage && cs.backgroundImage !== "none";
            const bgColor = cs.backgroundColor;
            const isTransparent =
                !bgColor ||
                bgColor === "transparent" ||
                bgColor === "rgba(0, 0, 0, 0)";
            if (hasImage || !isTransparent) {
                return cs.background || `${cs.backgroundColor} ${cs.backgroundImage}`;
            }
            curr = curr.parentElement;
        }
        return getComputedStyle(document.body).background;
    }

    /**
     * Smooth Hermite interpolation between 0 and 1.
     */
    private static smoothstep(edge0: number, edge1: number, x: number): number {
        const t = this.clamp((x - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    /**
     * Calculate 1D refraction profile using Snell's law with exact analytical
     * surface derivative, Schlick Fresnel attenuation, and smooth TIR roll-off.
     *
     * @param gt Glass thickness at peak
     * @param bw Bezel (edge transition) width
     * @param ri Refractive index of glass
     * @param samples Number of sample points. Default: 128
     * @param curvature Super-ellipse dome exponent. Default: 4
     * @return Float32Array of displacement values for contiguous memory mapping
     */
    public static calculateDisplacementMap1D(
        gt: number,
        bw: number,
        ri: number,
        samples = 128,
        curvature = 4
    ): Float32Array {
        const safeRi = Math.max(1, ri);
        const eta = 1 / safeRi;
        const etaSq = eta * eta;
        const p = Math.max(1.2, curvature);
        const f0 = Math.pow((safeRi - 1) / (safeRi + 1), 2);

        const result = new Float32Array(samples);

        for (let i = 0; i < samples; i++) {
            const x = i / samples;
            if (x <= 1e-5) continue;

            const u = 1 - x;
            const y = Math.pow(1 - Math.pow(u, p), 1 / p);
            if (y <= 1e-5) continue;

            // Exact analytical derivative of (1 - (1 - x)^p)^(1/p): ((1 - x) / y)^(p - 1)
            const dy = u <= 1e-6 ? 0 : Math.pow(u / Math.max(y, 1e-4), p - 1);
            const dySq = dy * dy;

            // cos^2(i) = ny^2 = 1 / (dy^2 + 1)
            const cosISq = 1 / (dySq + 1);

            // Snell's law discriminant: k = 1 - eta^2 * sin^2(i)
            const k = 1 - etaSq * (1 - cosISq);

            if (k > 0) {
                const mag = Math.sqrt(dySq + 1);
                const nx = -dy / mag;
                const ny = -1 / mag; // -cos(i)

                const sqrtk = Math.sqrt(k);
                const c = eta * ny + sqrtk;

                const rf0 = -c * nx;
                const rf1 = eta - c * ny;

                if (rf1 !== 0) {
                    const cosI = 1 / mag;
                    const fresnelReflect = f0 + (1 - f0) * Math.pow(1 - cosI, 5);
                    const transmission = 1 - fresnelReflect * 0.55;
                    const tirFade = this.smoothstep(0, 0.085, k);
                    const boundaryFeather = this.smoothstep(0, 0.035, x);

                    const rawDisp = rf0 * ((y * bw + gt) / rf1);
                    const maxAllowed = Math.max(gt * 1.5, bw * 1.5);
                    result[i] =
                        this.clamp(rawDisp, -maxAllowed, maxAllowed) *
                        tirFade *
                        transmission *
                        boundaryFeather;
                }
            }
        }

        return result;
    }

    /**
     * Sample a 1D displacement profile with linear interpolation.
     */
    private static sampleProfile(
        profile: Float32Array,
        edgeDist: number,
        bw: number
    ): number {
        const profileLen = profile.length - 1;
        const exactIdx = this.clamp(edgeDist / Math.max(1, bw), 0, 1) * profileLen;
        const idxLow = Math.floor(exactIdx);
        const idxHigh = Math.min(idxLow + 1, profileLen);
        const fraction = exactIdx - idxLow;
        return profile[idxLow] * (1 - fraction) + profile[idxHigh] * fraction;
    }

    /**
     * Interleaved Gradient Noise (triangular PDF in [-0.5, +0.5]) to eliminate
     * 8-bit quantization banding in SVG feDisplacementMap ramps.
     */
    private static ignTriangular(x: number, y: number): number {
        const f1 = (0.06711056 * x + 0.00583715 * y) % 1;
        const n1 = (52.9829189 * f1) % 1;
        const f2 = (0.06711056 * (x + 17) + 0.00583715 * (y + 31)) % 1;
        const n2 = (52.9829189 * f2) % 1;
        return (n1 + n2 - 1) * 0.5;
    }

    /**
     * Write normalized (dX, dY) displacement into RGBA ImageData with optional IGN dithering.
     */
    private static writeDispPixel(
        data: Uint8ClampedArray,
        idx: number,
        inx: number,
        iny: number,
        dVal: number,
        safeMaxD: number,
        op: number,
        px = 0,
        py = 0
    ): void {
        if (Math.abs(dVal) < 1e-4 || op <= 0) {
            data[idx] = 128;
            data[idx + 1] = 128;
            return;
        }
        const normDisp = dVal / safeMaxD;
        const dX = inx * normDisp;
        const dY = iny * normDisp;
        const dither = this.ignTriangular(px, py);
        data[idx] = Math.max(
            0,
            Math.min(255, Math.round(128 + dX * 127 * op + dither))
        );
        data[idx + 1] = Math.max(
            0,
            Math.min(255, Math.round(128 + dY * 127 * op - dither))
        );
    }

    /**
     * Write specular highlight into RGBA ImageData.
     * - `directionalBasis = false`: baked dual-lobe grayscale+alpha rim catchlight
     * - `directionalBasis = true`: normal-encoded RGB basis for real-time SVG feColorMatrix lighting
     *   (R = fresnel*(0.5+0.5*onx), G = fresnel*(0.5+0.5*ony), B = fresnel, A = op)
     */
    private static writeSpecularPixel(
        data: Uint8ClampedArray,
        idx: number,
        onx: number,
        ony: number,
        edgeDist: number,
        rimWidth: number,
        op: number,
        cornerBoost = 1,
        directionalBasis = false
    ): void {
        const t = this.clamp(1 - edgeDist / rimWidth, 0, 1);
        const fresnel = Math.min(1, Math.pow(t, 2.25) * cornerBoost);

        if (directionalBasis) {
            data[idx] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * onx)));
            data[idx + 1] = Math.min(255, Math.round(255 * fresnel * (0.5 + 0.5 * ony)));
            data[idx + 2] = Math.min(255, Math.round(255 * fresnel));
            data[idx + 3] = Math.min(255, Math.round(255 * op));
            return;
        }

        const lightX = Math.cos(Math.PI / 3);
        const lightY = Math.sin(Math.PI / 3);

        const dot = onx * lightX - ony * lightY;
        const primary = Math.pow(Math.max(0, -dot), 1.6);
        const bounce = Math.pow(Math.max(0, dot), 2.2) * 0.35;
        const ambientRim = 0.14;

        const intensity = Math.min(
            1,
            (primary * 0.9 + bounce + ambientRim) * fresnel
        );
        const c = Math.min(255, Math.round(255 * intensity));
        const alpha = Math.min(255, Math.round(255 * intensity * op));

        data[idx] = data[idx + 1] = data[idx + 2] = c;
        data[idx + 3] = alpha;
    }

    /**
     * Exact radial displacement map for Circle / Elliptical Lens shapes.
     * Ensures true isotropic radial symmetry with zero corner-box approximation.
     */
    public static calculateCircleDisplacementMap2D(
        cW: number,
        cH: number,
        oW: number,
        oH: number,
        bw: number,
        maxD: number,
        profile: Float32Array
    ): ImageData {
        const img = new ImageData(cW, cH);
        new Uint32Array(img.data.buffer).fill(0xff808080);

        const data = img.data;
        const rx = Math.max(1, oW * 0.5);
        const ry = Math.max(1, oH * 0.5);
        const minR = Math.min(rx, ry);
        const safeBw = Math.min(Math.max(1, bw), minR);
        const oX = Math.floor((cW - oW) / 2);
        const oY = Math.floor((cH - oH) / 2);
        const safeMaxD = maxD || 1;

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - ry;
            const nyNorm = py / ry;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - rx;
                const nxNorm = px / rx;

                const ellLen = Math.hypot(nxNorm, nyNorm);
                // Distance in px outside (>0) or inside (<0) the ellipse/circle rim
                const sd = (ellLen - 1) * minR;
                if (sd > 1) continue;

                const edgeDist = Math.max(0, -sd);
                if (edgeDist > safeBw) continue;

                const op = sd <= 0 ? 1 : 1 - sd;

                // Exact inward normal of ellipse/circle: -grad(f) = (-px/rx^2, -py/ry^2)
                const gx = -px / (rx * rx);
                const gy = -py / (ry * ry);
                const gLen = Math.hypot(gx, gy);
                const inx = gLen > 1e-8 ? gx / gLen : 0;
                const iny = gLen > 1e-8 ? gy / gLen : 0;

                const dVal = this.sampleProfile(profile, edgeDist, safeBw);
                const idx = ((oY + y1) * cW + oX + x1) * 4;
                this.writeDispPixel(data, idx, inx, iny, dVal, safeMaxD, op, x1, y1);
            }
        }
        return img;
    }

    /**
     * Exact radial specular catch-light and crescent bounce for Circle shapes.
     */
    public static calculateCircleSpecularHighlight(
        oW: number,
        oH: number,
        directionalBasis = false
    ): ImageData {
        const img = new ImageData(oW, oH);
        const data = img.data;
        const rx = Math.max(1, oW * 0.5);
        const ry = Math.max(1, oH * 0.5);
        const minR = Math.min(rx, ry);
        const rimWidth = Math.max(3, Math.min(12, minR * 0.16));

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - ry;
            const nyNorm = py / ry;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - rx;
                const nxNorm = px / rx;

                const ellLen = Math.hypot(nxNorm, nyNorm);
                const sd = (ellLen - 1) * minR;
                if (sd > 1) continue;

                const edgeDist = Math.max(0, -sd);
                if (edgeDist > rimWidth) continue;

                const op = sd <= 0 ? 1 : 1 - sd;
                const gx = px / (rx * rx);
                const gy = py / (ry * ry);
                const gLen = Math.hypot(gx, gy);
                const onx = gLen > 1e-8 ? gx / gLen : 0;
                const ony = gLen > 1e-8 ? gy / gLen : 0;

                const idx = (y1 * oW + x1) * 4;
                this.writeSpecularPixel(
                    data,
                    idx,
                    onx,
                    ony,
                    edgeDist,
                    rimWidth,
                    op,
                    1,
                    directionalBasis
                );
            }
        }
        return img;
    }

    /**
     * Exact capsule/stadium spine SDF displacement map for Pill shapes.
     * Supports both horizontal and vertical pills with C¹-continuous normals
     * where semicircular end-caps meet the straight waist.
     */
    public static calculatePillDisplacementMap2D(
        cW: number,
        cH: number,
        oW: number,
        oH: number,
        bw: number,
        maxD: number,
        profile: Float32Array
    ): ImageData {
        const img = new ImageData(cW, cH);
        new Uint32Array(img.data.buffer).fill(0xff808080);

        const data = img.data;
        const hx = oW * 0.5;
        const hy = oH * 0.5;
        const horizontal = oW >= oH;
        const capR = Math.max(1, Math.min(hx, hy));
        const spineHalf = Math.max(0, Math.max(hx, hy) - capR);
        const safeBw = Math.min(Math.max(1, bw), capR);

        const oX = Math.floor((cW - oW) / 2);
        const oY = Math.floor((cH - oH) / 2);
        const safeMaxD = maxD || 1;

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - hy;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - hx;

                const sx = horizontal ? this.clamp(px, -spineHalf, spineHalf) : 0;
                const sy = horizontal ? 0 : this.clamp(py, -spineHalf, spineHalf);

                const dx = px - sx;
                const dy = py - sy;
                const distFromSpine = Math.hypot(dx, dy);
                const sd = distFromSpine - capR;

                if (sd > 1) continue;
                const edgeDist = Math.max(0, -sd);
                if (edgeDist > safeBw) continue;

                const op = sd <= 0 ? 1 : 1 - sd;
                const invLen = distFromSpine > 1e-6 ? 1 / distFromSpine : 0;
                const inx = -dx * invLen;
                const iny = -dy * invLen;

                const dVal = this.sampleProfile(profile, edgeDist, safeBw);
                const idx = ((oY + y1) * cW + oX + x1) * 4;
                this.writeDispPixel(data, idx, inx, iny, dVal, safeMaxD, op, x1, y1);
            }
        }
        return img;
    }

    /**
     * Exact seamless capsule rim specular highlight for Pill shapes.
     */
    public static calculatePillSpecularHighlight(
        oW: number,
        oH: number,
        directionalBasis = false
    ): ImageData {
        const img = new ImageData(oW, oH);
        const data = img.data;
        const hx = oW * 0.5;
        const hy = oH * 0.5;
        const horizontal = oW >= oH;
        const capR = Math.max(1, Math.min(hx, hy));
        const spineHalf = Math.max(0, Math.max(hx, hy) - capR);
        const rimWidth = Math.max(3, Math.min(10, capR * 0.16));

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - hy;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - hx;

                const sx = horizontal ? this.clamp(px, -spineHalf, spineHalf) : 0;
                const sy = horizontal ? 0 : this.clamp(py, -spineHalf, spineHalf);

                const dx = px - sx;
                const dy = py - sy;
                const distFromSpine = Math.hypot(dx, dy);
                const sd = distFromSpine - capR;

                if (sd > 1) continue;
                const edgeDist = Math.max(0, -sd);
                if (edgeDist > rimWidth) continue;

                const op = sd <= 0 ? 1 : 1 - sd;
                const invLen = distFromSpine > 1e-6 ? 1 / distFromSpine : 0;
                const onx = dx * invLen;
                const ony = dy * invLen;

                const idx = (y1 * oW + x1) * 4;
                this.writeSpecularPixel(
                    data,
                    idx,
                    onx,
                    ony,
                    edgeDist,
                    rimWidth,
                    op,
                    1,
                    directionalBasis
                );
            }
        }
        return img;
    }

    /**
     * Rounded-rectangle / continuous-squircle SDF displacement map for Card shapes.
     * Supports `cornerSmoothing` (p >= 2): p=2 gives standard circular arcs,
     * p=2.6–3.5 gives smooth continuous-curvature squircle corners.
     */
    public static calculateCardDisplacementMap2D(
        cW: number,
        cH: number,
        oW: number,
        oH: number,
        rad: number,
        bw: number,
        maxD: number,
        profile: Float32Array,
        cornerSmoothing = 2
    ): ImageData {
        const img = new ImageData(cW, cH);
        new Uint32Array(img.data.buffer).fill(0xff808080);

        const data = img.data;
        const hx = oW * 0.5;
        const hy = oH * 0.5;
        const safeRad = Math.min(Math.max(0, rad), Math.min(hx, hy));
        const bx = hx - safeRad;
        const by = hy - safeRad;
        const safeBw = Math.max(1, bw);
        const p = Math.max(2, cornerSmoothing);
        const invP = 1 / p;

        const oX = Math.floor((cW - oW) / 2);
        const oY = Math.floor((cH - oH) / 2);
        const safeMaxD = maxD || 1;

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - hy;
            const sy = py >= 0 ? 1 : -1;
            const qy = Math.abs(py) - by;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - hx;
                const sx = px >= 0 ? 1 : -1;
                const qx = Math.abs(px) - bx;

                const outX = qx > 0 ? qx : 0;
                const outY = qy > 0 ? qy : 0;

                let outLen: number;
                if (p === 2) {
                    outLen = Math.hypot(outX, outY);
                } else {
                    outLen = Math.pow(
                        Math.pow(outX, p) + Math.pow(outY, p),
                        invP
                    );
                }
                const sd = outLen + Math.min(Math.max(qx, qy), 0) - safeRad;

                if (sd > 1) continue;
                const edgeDist = Math.max(0, -sd);
                if (edgeDist > safeBw) continue;

                const op = sd <= 0 ? 1 : 1 - sd;

                let inx = 0;
                let iny = 0;
                if (qx > 0 && qy > 0) {
                    if (p === 2) {
                        const invLen = outLen > 1e-6 ? 1 / outLen : 0;
                        inx = -sx * qx * invLen;
                        iny = -sy * qy * invLen;
                    } else {
                        const gx = sx * Math.pow(outX, p - 1);
                        const gy = sy * Math.pow(outY, p - 1);
                        const gLen = Math.hypot(gx, gy);
                        inx = gLen > 1e-6 ? -gx / gLen : 0;
                        iny = gLen > 1e-6 ? -gy / gLen : 0;
                    }
                } else if (qx > qy) {
                    inx = -sx;
                } else {
                    iny = -sy;
                }

                const dVal = this.sampleProfile(profile, edgeDist, safeBw);
                const idx = ((oY + y1) * cW + oX + x1) * 4;
                this.writeDispPixel(data, idx, inx, iny, dVal, safeMaxD, op, x1, y1);
            }
        }
        return img;
    }

    /**
     * Architectural dual-lobe specular + subtle corner highlight for Card shapes.
     */
    public static calculateCardSpecularHighlight(
        oW: number,
        oH: number,
        rad: number,
        cornerSmoothing = 2,
        directionalBasis = false
    ): ImageData {
        const img = new ImageData(oW, oH);
        const data = img.data;

        const hx = oW * 0.5;
        const hy = oH * 0.5;
        const safeRad = Math.min(Math.max(0, rad), Math.min(hx, hy));
        const bx = hx - safeRad;
        const by = hy - safeRad;
        const rimWidth = Math.max(2.5, Math.min(10, Math.min(oW, oH) * 0.12));
        const p = Math.max(2, cornerSmoothing);
        const invP = 1 / p;

        for (let y1 = 0; y1 < oH; y1++) {
            const py = y1 + 0.5 - hy;
            const sy = py >= 0 ? 1 : -1;
            const qy = Math.abs(py) - by;

            for (let x1 = 0; x1 < oW; x1++) {
                const px = x1 + 0.5 - hx;
                const sx = px >= 0 ? 1 : -1;
                const qx = Math.abs(px) - bx;

                const outX = qx > 0 ? qx : 0;
                const outY = qy > 0 ? qy : 0;
                const outLen =
                    p === 2
                        ? Math.hypot(outX, outY)
                        : Math.pow(Math.pow(outX, p) + Math.pow(outY, p), invP);
                const sd = outLen + Math.min(Math.max(qx, qy), 0) - safeRad;

                if (sd > 1) continue;
                const edgeDist = Math.max(0, -sd);
                if (edgeDist > rimWidth) continue;

                const op = sd <= 0 ? 1 : 1 - sd;

                let onx = 0;
                let ony = 0;
                let cornerBoost = 1;
                if (qx > 0 && qy > 0) {
                    cornerBoost = 1.12;
                    if (p === 2) {
                        const invLen = outLen > 1e-6 ? 1 / outLen : 0;
                        onx = sx * qx * invLen;
                        ony = sy * qy * invLen;
                    } else {
                        const gx = sx * Math.pow(outX, p - 1);
                        const gy = sy * Math.pow(outY, p - 1);
                        const gLen = Math.hypot(gx, gy);
                        onx = gLen > 1e-6 ? gx / gLen : 0;
                        ony = gLen > 1e-6 ? gy / gLen : 0;
                    }
                } else if (qx > qy) {
                    onx = sx;
                } else {
                    ony = sy;
                }

                const idx = (y1 * oW + x1) * 4;
                this.writeSpecularPixel(
                    data,
                    idx,
                    onx,
                    ony,
                    edgeDist,
                    rimWidth,
                    op,
                    cornerBoost,
                    directionalBasis
                );
            }
        }
        return img;
    }

    /**
     * Calculate 2D displacement map for a rounded rectangle glass effects
     * (Preserved for backwards compatibility — delegates to Card SDF.)
     */
    public static calculateDisplacementMap2D(
        cW: number,
        cH: number,
        oW: number,
        oH: number,
        rad: number,
        bw: number,
        maxD: number,
        profile: Float32Array
    ): ImageData {
        return this.calculateCardDisplacementMap2D(
            cW,
            cH,
            oW,
            oH,
            rad,
            bw,
            maxD,
            profile,
            2
        );
    }

    /**
     * Calculate dual-lobe specular and Fresnel rim highlight for glass reflection
     * (Preserved for backwards compatibility — delegates to Card specular.)
     */
    public static calculateSpecularHighlight(
        oW: number,
        oH: number,
        rad: number
    ) {
        return this.calculateCardSpecularHighlight(oW, oH, rad, 2);
    }

    /**
     * Convert ImageData to a data URL (blob URL)
     * Useful for embedding canvas images in SVG filters
     * @param d ImageData to convert
     * @return Promise resolving to an object URL (blob:// path)
     */
    public static imageDataToObjectURL(d: ImageData): Promise<string> {
        return new Promise((resolve, reject) => {
            const c = document.createElement("canvas");
            c.width = d.width;
            c.height = d.height;
            c.getContext("2d", {willReadFrequently: true})?.putImageData(d, 0, 0);
            c.toBlob(
                (blob) => {
                    if (!blob) {
                        reject(new Error("canvas.toBlob returned null"));
                        return;
                    }
                    resolve(URL.createObjectURL(blob));
                },
                "image/png"
            );
        });
    }

    /**
     * Mulberry32 — a fast, deterministic, seedable 32-bit PRNG.
     * Deterministic seeding means the fracture pattern is reproducible
     * for the same element dimensions, which makes debugging easy.
     */
    public static _mkRng(seed: number): () => number {
        return function () {
            seed |= 0;
            seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
}