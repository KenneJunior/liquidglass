import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ALPHA_MASK_PRESETS,
  computeTypographyFontSize,
  createPresetMaskSvg,
  createPresetMaskUrl,
  createTypographyMaskSvg,
  createTypographyMaskUrl,
  escapeXmlText,
  normalizeSvgMaskMarkup,
  svgToMaskDataUrl,
  type AlphaMaskShapeId,
} from "../src/core/AlphaMaskUtils.ts";

describe("AlphaMaskUtils", () => {
  it("escapes XML special characters cleanly", () => {
    assert.equal(
      escapeXmlText(`<LG & "Glass" '3D'>`),
      "&lt;LG &amp; &quot;Glass&quot; &apos;3D&apos;&gt;"
    );
  });

  it("generates valid SVG and UTF-8 data URLs for all built-in icon and badge presets", () => {
    const shapePresets = ALPHA_MASK_PRESETS.filter(
      (p): p is typeof p & { id: AlphaMaskShapeId } => p.id !== "typography"
    );
    assert.ok(shapePresets.length >= 9);

    for (const preset of shapePresets) {
      const svg = createPresetMaskSvg(preset.id, 200);
      assert.match(svg, /^<svg\b[^>]*width="200"[^>]*height="200"[^>]*viewBox="0 0 240 240"/);
      assert.ok(svg.includes("#ffffff"), `preset ${preset.id} should render solid white alpha fill`);
      assert.ok(svg.endsWith("</svg>"));

      const url = createPresetMaskUrl(preset.id, 200);
      assert.ok(url.startsWith("data:image/svg+xml;charset=utf-8,"));
      const decoded = decodeURIComponent(url.split(",")[1]);
      assert.ok(decoded.includes("<svg"));
    }
  });

  it("sizes typography glyphs proportionally to text length and container dimensions", () => {
    const single = computeTypographyFontSize("α", 360, 144);
    const word = computeTypographyFontSize("GLASS", 360, 144);
    const longWord = computeTypographyFontSize("LIQUIDGLASS", 360, 144);

    assert.ok(single > word, "single glyph should render larger than a 5-letter word");
    assert.ok(word > longWord, "longer wordmark should scale down to preserve EDT padding");
    assert.ok(longWord >= 18);
  });

  it("builds safe bold typography SVG masks with escaped user text", () => {
    const svg = createTypographyMaskSvg(`A&B<3>`, {
      width: 320,
      height: 120,
      fontWeight: 900,
    });
    assert.match(svg, /width="320"/);
    assert.match(svg, /height="120"/);
    assert.match(svg, /viewBox="0 0 320 120"/);
    assert.ok(svg.includes("A&amp;B&lt;3&gt;"));
    assert.ok(!svg.includes("<3>"));

    const url = createTypographyMaskUrl("LG", { width: 240, height: 120 });
    assert.ok(url.startsWith("data:image/svg+xml;charset=utf-8,"));
    assert.ok(!url.includes("#"), "encoded data URL must escape # for safe CSS url() usage");
  });

  it("normalizes uploaded SVG markup, injects missing dimensions from viewBox, and strips scripts", () => {
    const dirty = `<!-- comment --><svg viewBox="0 0 120 80" onload="alert(1)"><script>evil()</script><circle cx="60" cy="40" r="30" onclick="hack()" fill="#fff"/></svg>`;
    const clean = normalizeSvgMaskMarkup(dirty);

    assert.ok(clean.startsWith("<svg"));
    assert.ok(clean.includes('xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(clean.includes('width="120"'));
    assert.ok(clean.includes('height="80"'));
    assert.ok(!clean.includes("<script"));
    assert.ok(!clean.includes("onload="));
    assert.ok(!clean.includes("onclick="));

    const dataUrl = svgToMaskDataUrl(clean);
    assert.ok(dataUrl.startsWith("data:image/svg+xml;charset=utf-8,"));
  });

  it("rejects non-SVG input during normalization", () => {
    assert.throws(() => normalizeSvgMaskMarkup("<div>not svg</div>"), /Invalid SVG markup/);
  });
});
