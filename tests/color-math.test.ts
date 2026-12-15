import assert from "node:assert/strict";
import test from "node:test";
import { adjustHexColor } from "../src/application/style-sliders";
import {
  linearizeSrgbByte,
  relativeLuminance,
  srgbContrastRatio,
} from "../src/domain/color";
import { convertColor } from "../src/domain/color-profile";
import { contrastRatio } from "../src/domain/design-lint";

test("all 256 channel values retain the design checker's original transfer curve", () => {
  // The old and new cutoffs both fall strictly between bytes 10 and 11.
  for (let byte = 0; byte <= 255; byte++) {
    const v = byte / 255;
    const legacy = v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    assert.equal(linearizeSrgbByte(byte), legacy, `byte ${byte}`);
    assert.equal(relativeLuminance(byte, 0, 0), 0.2126 * legacy);
    assert.equal(relativeLuminance(0, byte, 0), 0.7152 * legacy);
    assert.equal(relativeLuminance(0, 0, byte), 0.0722 * legacy);
  }
});

test("design lint retains hex normalization and display rounding while QA uses full precision", () => {
  assert.equal(contrastRatio("  #AbC ", "fff"), 1.96);
  assert.equal(contrastRatio("bad input", "#fff"), 21);
  assert.equal(contrastRatio("#5d7c82", "#ffffff"), 4.5);
  assert.ok(srgbContrastRatio("#5d7c82", "#ffffff") < 4.5);
});

test("profile conversion preserves alpha and hue shifts preserve the existing lightness search", () => {
  assert.equal(convertColor("#33669942", "srgb", "display-p3"), "#40659542");
  assert.equal(convertColor("#33669967", "display-p3", "srgb"), "#1b689d67");
  assert.equal(adjustHexColor("#336699", 1.8, 180), "#995008");
  assert.equal(adjustHexColor("#336699", 0.2, -100), "#5f705c");
  assert.equal(adjustHexColor("#0a0b08", 0.8, 10), "#0a0b08");
});
