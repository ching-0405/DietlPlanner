const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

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
vm.runInContext(extractFunction(appSource, "getMacroRatioLimitWarnings"), context);

assert.deepStrictEqual(
  JSON.parse(JSON.stringify(vm.runInContext(
    "getMacroRatioLimitWarnings(61,31,21,false)",
    context
  ))),
  [
    { key: "carb", label: "醣類", ratio: 61, max: 60 },
    { key: "fat", label: "脂質", ratio: 31, max: 30 },
    { key: "protein", label: "蛋白質", ratio: 21, max: 20 }
  ]
);

assert.strictEqual(
  vm.runInContext("getMacroRatioLimitWarnings(61,31,21,true).length", context),
  0,
  "Disease mode must suppress upper-limit warnings"
);

assert.strictEqual(
  vm.runInContext("getMacroRatioLimitWarnings(60,30,20,false).length", context),
  0,
  "Values at the upper limits are allowed"
);

const cssSource = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
const htmlSource = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
assert(cssSource.includes(".exchange-table .subtotal-row.percent-row"));
assert(cssSource.includes("overflow-wrap: anywhere"));
assert(cssSource.includes("overflow: hidden"));
assert(htmlSource.includes('<td colspan="15" class="protein-per-kg-merged">'));
assert(htmlSource.includes('class="protein-per-kg-value"'));
assert(htmlSource.includes('protein-per-kg-row" style="background: #ffffff;'));
assert(appSource.includes("proteinTitle.colSpan = 9 + activeMealKeys.length"));
assert(appSource.includes('classList.toggle("meal-count-one", count === 1)'));
assert(appSource.includes("function resetMenuPlanningDays()"));
assert(appSource.includes("resetMenuPlanningDays();"));
assert(cssSource.includes(".exchange-table.meal-count-one .meal-count-selector"));

console.log("Nutrient ratio warning and overflow tests passed");
