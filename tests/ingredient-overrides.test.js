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
    extractFunction(appSource, "detectFoodCategory"),
    extractFunction(appSource, "detectFoodColor"),
  ].join("\n"),
  context
);

const cases = [
  ["蛤蠣", "豆魚蛋肉類(低脂)", "白色"],
  ["文蛤", "豆魚蛋肉類(低脂)", "白色"],
  ["蝦仁", "豆魚蛋肉類(低脂)", "白色"],
  ["豬肝", "豆魚蛋肉類(低脂)", "棕褐色"],
];

for (const [name, category, color] of cases) {
  const override = vm.runInContext(`getFixedIngredientOverride(${JSON.stringify(name)})`, context);
  assert.strictEqual(override.category, category, `${name} category`);

  const detectedCategory = vm.runInContext(`detectFoodCategory(${JSON.stringify(name)})`, context);
  assert.strictEqual(detectedCategory, "豆魚蛋肉", `${name} detected category`);

  const detectedColor = vm.runInContext(`detectFoodColor(${JSON.stringify(name)}, "蔬菜類")`, context);
  assert.strictEqual(detectedColor, color, `${name} color`);
}

console.log("Ingredient override tests passed");
