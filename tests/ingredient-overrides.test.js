const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const appSource = fs.readFileSync(
  require("path").join(__dirname, "..", "app.js"),
  "utf8"
);

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert(start >= 0, `Cannot find ${name}`);
  const braceStart = source.indexOf("{", start);
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Cannot parse ${name}`);
}

const context = {};
vm.createContext(context);
vm.runInContext(
  [
    extractFunction(appSource, "getFixedIngredientOverride"),
    "const PROTEIN_EXCHANGE_CATEGORIES = [\"豆魚蛋肉類(低脂)\", \"豆魚蛋肉類(中脂)\", \"豆魚蛋肉類(高脂)\"];",
    "const STANDARD_FOOD_CATEGORIES = [\"豆魚蛋肉\", \"全穀雜糧\", \"低氮澱粉\", \"蔬菜類\", \"調味\", \"調味蔬菜\", \"水果類\", \"乳品類\", \"油脂與堅果種子\", \"自訂食材\"];",
    "function findOfficialFoodExchangeItem() { return null; }",
    extractFunction(appSource, "getProteinExchangeCategory"),
    extractFunction(appSource, "getSeasoningCategory"),
    extractFunction(appSource, "normalizeFoodCategory"),
    extractFunction(appSource, "detectFoodCategory"),
    extractFunction(appSource, "detectFoodColor"),
    extractFunction(appSource, "getDualFoodColorPalette"),
  ].join("\n"),
  context
);

const cases = [
  ["蛤蠣", "豆魚蛋肉", "豆魚蛋肉類(低脂)", "白色"],
  ["蛤蜊", "豆魚蛋肉", "豆魚蛋肉類(低脂)", "白色"],
  ["文蛤", "豆魚蛋肉", "豆魚蛋肉類(低脂)", "白色"],
  ["蝦仁", "豆魚蛋肉", "豆魚蛋肉類(低脂)", "橙色/紅色"],
  ["豬肝", "豆魚蛋肉", "豆魚蛋肉類(低脂)", "棕褐色"],
  ["小白菜", "蔬菜類", "", "嫩綠色/深綠色"],
];

for (const [name, category, proteinCategory, color] of cases) {
  const override = vm.runInContext(`getFixedIngredientOverride(${JSON.stringify(name)})`, context);
  assert.strictEqual(override.category, proteinCategory || category, `${name} override category`);
  if (["蛤蠣", "蛤蜊", "文蛤"].includes(name)) {
    assert.strictEqual(override.rawWeight, 160, `${name} raw weight`);
  }

  const detectedCategory = vm.runInContext(`detectFoodCategory(${JSON.stringify(name)})`, context);
  assert.strictEqual(detectedCategory, category, `${name} detected category`);

  const detectedColor = vm.runInContext(`detectFoodColor(${JSON.stringify(name)}, "蔬菜類")`, context);
  assert.strictEqual(detectedColor, color, `${name} color`);
}

assert.strictEqual(
  vm.runInContext('getProteinExchangeCategory("小白菜", "蔬菜類")', context),
  "",
  "Vegetable overrides must not be treated as protein categories"
);
assert.strictEqual(
  vm.runInContext('getProteinExchangeCategory("蝦仁", "豆魚蛋肉類(低脂)")', context),
  "豆魚蛋肉類(低脂)",
  "Protein overrides must preserve their protein category"
);

const shrimpPalette = vm.runInContext(
  'getDualFoodColorPalette("蝦仁")',
  context
);
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(shrimpPalette)),
  { label: "橙色/紅色", colors: ["#F26430", "#D94A2B"] }
);

const bokChoyPalette = vm.runInContext(
  'getDualFoodColorPalette("小白菜")',
  context
);
assert.deepStrictEqual(
  JSON.parse(JSON.stringify(bokChoyPalette)),
  { label: "嫩綠色/深綠色", colors: ["#C8DEC0", "#2E7D32"] }
);

console.log("Ingredient override tests passed");
