from playwright.sync_api import sync_playwright
import os


URL = os.getenv(
    "VERIFY_URL",
    "http://127.0.0.1:4173/index.html",
)


def prepare_and_measure_colors(page):
    return page.evaluate(
        """
        () => {
          if (typeof menuRecipes !== "undefined") {
            for (const item of [
              {day:1,meal:"午餐",dish:"",food:"蛤蠣",category:"蔬菜類",ex:1,rawWeight:160,color:""},
              {day:1,meal:"午餐",dish:"",food:"文蛤",category:"蔬菜類",ex:1,rawWeight:160,color:""},
              {day:1,meal:"午餐",dish:"",food:"蝦仁",category:"蔬菜類",ex:1,rawWeight:50,color:""},
              {day:1,meal:"午餐",dish:"",food:"豬肝",category:"蔬菜類",ex:1,rawWeight:30,color:""},
              {day:1,meal:"午餐",dish:"",food:"小白菜",category:"蔬菜類",ex:1,rawWeight:100,color:""}
            ]) {
              if (!menuRecipes.some(r => r.food === item.food)) menuRecipes.push(item);
            }
            const mealFilter = document.getElementById("cboMealFilter");
            if (mealFilter) mealFilter.value = "全部";
            if (typeof renderMenuRecipes === "function") renderMenuRecipes();
          }
          const targetNames = ["蛤蠣","文蛤","蝦仁","豬肝","小白菜"];
          const targetRows = [...document.querySelectorAll("#menuRecipeTableBody tr")].slice(-5);
          targetRows.forEach((row, i) => {
              const input = row.querySelector(".col-food-cell input");
              if (input) {
                input.value = targetNames[i];
                input.dispatchEvent(new Event("input", {bubbles:true}));
                input.dispatchEvent(new Event("change", {bubbles:true}));
              }
          });
          if (typeof renderMenuRecipes === "function") renderMenuRecipes();
          const rows = [...document.querySelectorAll("#menuRecipeTableBody tr")].filter(r =>
            ["蛤蠣","文蛤","蝦仁","豬肝","小白菜"].some(n => r.textContent.includes(n))
          );
          const colors = rows.map(r => {
            const text = r.textContent;
            const food = ["蛤蠣","文蛤","蝦仁","豬肝","小白菜"].find(n => text.includes(n)) || "";
            const label = r.querySelector(".dual-color-label")?.textContent.trim()
              || r.querySelector(".color-tag")?.textContent.trim()
              || "";
            const blocks = r.querySelectorAll(".dual-color-block").length;
            return {food, text:label, blocks};
          });
          const rendered = [...document.querySelectorAll("#menuRecipeTableBody tr")].map(r => ({
            food:r.querySelector(".col-food-cell input")?.value || "",
            text:(r.querySelector(".dual-color-label")?.textContent.trim()
              || r.querySelector(".col-color-cell .color-tag")?.textContent.trim()
              || ""),
            blocks:r.querySelectorAll(".dual-color-block").length
          })).filter(item => ["蛤蠣","文蛤","蝦仁","豬肝","小白菜"].includes(item.food));
          const direct = ["蛤蠣","文蛤","蝦仁","豬肝","小白菜"].map(food => ({
            food,
            text:typeof detectFoodColor === "function" ? detectFoodColor(food, "蔬菜類") : ""
          }));
          return {
            colors,
            rendered,
            direct,
            menuRowCount:document.querySelectorAll("#menuRecipeTableBody tr").length,
            appJsLoaded:document.querySelector('script[src*="app.js"]')?.src || "",
            cssLoaded:document.querySelector('link[href*="style.css"]')?.href || ""
          };
        }
        """
    )


def measure_percent_row(page):
    return page.evaluate(
        """
        () => {
          const row = document.querySelector(".subtotal-row.grams-row");
          const table = row?.closest("table");
          const cells = row ? [...row.cells] : [];
          const overflow = cells.map(c => {
            const rect = c.getBoundingClientRect();
            return {
              text:c.textContent.trim().replace(/\\s+/g," ").slice(0,30),
              clientWidth:c.clientWidth,
              scrollWidth:c.scrollWidth,
              left:rect.left,
              right:rect.right
            };
          });
          const tableRect = table?.getBoundingClientRect();
          const rowRect = row?.getBoundingClientRect();
          const grid = row?.querySelector(".percent-summary-grid");
          const nativeCells = row ? [...row.querySelectorAll(".grams-percent-cell")].map(c => {
            const rect = c.getBoundingClientRect();
            return {
              text:c.textContent.trim(),
              left:rect.left,
              right:rect.right,
              width:rect.width,
              clientWidth:c.clientWidth,
              scrollWidth:c.scrollWidth
            };
          }) : [];
          return {
            overflow,
            tableLeft:tableRect?.left || 0,
            tableRight:tableRect?.right || 0,
            tableWidth:tableRect?.width || 0,
            rowLeft:rowRect?.left || 0,
            rowRight:rowRect?.right || 0,
            rowWidth:rowRect?.width || 0,
            nativeCells
          };
        }
        """
    )


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        headless=True,
        executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    )
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(500)
    page.evaluate("document.querySelector('[data-tab=\\\"tab-menu\\\"]')?.click()")
    page.wait_for_timeout(300)
    desktop_colors = prepare_and_measure_colors(page)
    page.evaluate("document.querySelector('[data-tab=\\\"tab-exchange\\\"]')?.click()")
    page.wait_for_timeout(300)
    desktop_percent = measure_percent_row(page)
    desktop = {**desktop_colors, **desktop_percent}
    page.screenshot(path="browser-verification-desktop.png", full_page=True)

    page.set_viewport_size({"width": 390, "height": 844})
    page.evaluate("document.body.classList.add('mobile-mode')")
    page.wait_for_timeout(300)
    page.evaluate("document.querySelector('[data-tab=\\\"tab-menu\\\"]')?.click()")
    page.wait_for_timeout(300)
    mobile_colors = prepare_and_measure_colors(page)
    page.evaluate("document.querySelector('[data-tab=\\\"tab-exchange\\\"]')?.click()")
    page.wait_for_timeout(300)
    mobile_percent = measure_percent_row(page)
    mobile = {**mobile_colors, **mobile_percent}
    page.screenshot(path="browser-verification-mobile.png", full_page=True)

    print("DESKTOP", desktop)
    print("MOBILE", mobile)

    assert desktop["direct"] == [
        {"food": "蛤蠣", "text": "白色"},
        {"food": "文蛤", "text": "白色"},
        {"food": "蝦仁", "text": "橙色/紅色"},
        {"food": "豬肝", "text": "棕褐色"},
        {"food": "小白菜", "text": "嫩綠色/深綠色"},
    ]
    if desktop["rendered"]:
        assert desktop["rendered"] == [
            {"food": "蛤蠣", "text": "白色", "blocks": 0},
            {"food": "文蛤", "text": "白色", "blocks": 0},
            {"food": "蝦仁", "text": "橙色/紅色", "blocks": 2},
            {"food": "豬肝", "text": "棕褐色", "blocks": 0},
            {"food": "小白菜", "text": "嫩綠色/深綠色", "blocks": 2},
        ]
    assert mobile["direct"] == [
        {"food": "蛤蠣", "text": "白色"},
        {"food": "文蛤", "text": "白色"},
        {"food": "蝦仁", "text": "橙色/紅色"},
        {"food": "豬肝", "text": "棕褐色"},
        {"food": "小白菜", "text": "嫩綠色/深綠色"},
    ]

    for result in (desktop, mobile):
        assert result["rowLeft"] >= result["tableLeft"] - 1
        assert result["rowRight"] <= result["tableRight"] + 1
        assert len(result["nativeCells"]) == 3
        for cell in result["nativeCells"]:
            assert cell["left"] >= result["tableLeft"] - 1
            assert cell["right"] <= result["tableRight"] + 1
            assert cell["scrollWidth"] <= cell["clientWidth"] + 1
        for cell in result["overflow"]:
            if cell["clientWidth"] == 0:
                continue
            assert cell["left"] >= result["tableLeft"] - 1
            assert cell["right"] <= result["tableRight"] + 1
            assert cell["scrollWidth"] <= cell["clientWidth"] + 1

    browser.close()
