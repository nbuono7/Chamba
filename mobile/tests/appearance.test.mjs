import test from "node:test";
import assert from "node:assert/strict";
import { brand } from "../src/brand.ts";
import { highlightHouse } from "../src/houseHighlight.ts";
import { blendPalette, palettes } from "../src/theme.ts";
test("every specialty highlights one zone and one corresponding feature", () => {
  for (const name of [
    "Plomería",
    "Electricidad",
    "Gas",
    "Cerrajería",
    "Pintura",
    "Albañilería",
    "Limpieza",
    "Fletes",
    "Jardinería",
    "Jardinero",
  ]) {
    const svg = highlightHouse(brand.house, name);
    assert.equal((svg.match(/fill="#F2D8C8"/g) || []).length, 1, name);
    assert.equal((svg.match(/stroke-width="4"/g) || []).length, 1, name);
  }
  assert.equal(highlightHouse(brand.house, "unknown"), brand.house);
  assert.equal(highlightHouse(brand.house), brand.house);
  assert.equal(
    highlightHouse(brand.house, "plomeria"),
    highlightHouse(brand.house, "Plomería"),
  );
});
test("theme blends all colors and clamps endpoints", () => {
  for (const key of Object.keys(palettes.light)) {
    assert.equal(
      blendPalette(0)[key].toUpperCase(),
      palettes.light[key].toUpperCase(),
    );
    assert.equal(
      blendPalette(1)[key].toUpperCase(),
      palettes.dark[key].toUpperCase(),
    );
    assert.notEqual(blendPalette(0.5)[key], blendPalette(0)[key]);
  }
  assert.deepEqual(blendPalette(-1), blendPalette(0));
  assert.deepEqual(blendPalette(2), blendPalette(1));
});
