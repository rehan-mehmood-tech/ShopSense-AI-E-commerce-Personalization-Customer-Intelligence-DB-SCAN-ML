const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { join } = require("node:path");
const { chromium } = require("../.cache/browser-tools/node_modules/playwright-core");

const base = process.env.SHOPSENSE_FRONTEND_URL || "http://127.0.0.1:8443";
const executablePath = process.env.SHOPSENSE_CHROME_PATH ||
  (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "/usr/bin/google-chrome");
const screenshots = join(__dirname, "..", "docs", "screenshots");
const discover = /Discover products/;
const workspaces = [
  ["discover", discover, ".product-card", "01-discover.png"],
  ["segments", /Discover patterns/, ".recharts-scatter-symbol", "02-segmentation-lab.png"],
  ["customer", /Behavior within/, ".purchase-history tbody tr", "03-customer-intelligence.png"],
  ["affinity", /Explore purchasing relationships/, ".network-node", "04-product-affinity.png"],
  ["model", /Technical transparency/, ".model-eval-table tbody tr", "05-model-intelligence.png"],
];

async function openWorkspace(page, [workspace, title, content], params = "") {
  await page.goto(base + "/?workspace=" + workspace + params, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: title }).waitFor();
  await page.locator(content).first().waitFor({ state: "attached" });
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

async function checkLayout(page, width, workspace) {
  const layout = await page.evaluate(() => {
    const main = document.querySelector(".main-scroll");
    const elements = [...document.querySelectorAll(".page, .page > section, .topbar, footer, .chart-panel, .product-focus")];
    return {
      width: document.documentElement.scrollWidth,
      mainScrollWidth: main.scrollWidth,
      mainWidth: main.clientWidth,
      shellTop: document.querySelector(".app-shell").getBoundingClientRect().top,
      topbarExposed: !!document.elementFromPoint(innerWidth - 20, 20)?.closest(".topbar"),
      pageHeight: document.scrollingElement.scrollHeight,
      viewportHeight: innerHeight,
      bad: elements.filter((item) => {
        const box = item.getBoundingClientRect();
        return box.width && (box.left < -1 || box.right > innerWidth + 1);
      }).map((item) => item.className),
      scrolled: (() => {
        main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
        return main.scrollTop > 0 &&
          main.querySelector("footer").getBoundingClientRect().bottom <= main.getBoundingClientRect().bottom + 2;
      })(),
    };
  });
  assert.ok(layout.width <= width && layout.mainScrollWidth <= layout.mainWidth + 1 && layout.bad.length === 0,
    workspace + " overflows at " + width + "px: " + JSON.stringify(layout));
  assert.ok(layout.scrolled, workspace + " footer cannot be reached at " + width + "px");
  assert.equal(layout.shellTop, 0, workspace + " app shell should start at the top of the viewport");
  assert.ok(layout.topbarExposed, workspace + " top bar is covered");
  assert.ok(layout.pageHeight <= layout.viewportHeight + 1, workspace + " host document scrolls outside the app");
  await page.evaluate(() => document.querySelector(".main-scroll").scrollTo({ top: 0, behavior: "instant" }));
}

async function searchCustomer(page, buttonName, id) {
  await page.getByRole("button", { name: buttonName }).click();
  await page.getByRole("textbox", { name: "Search customer ID or country" }).fill(id);
  await page.locator(".customer-results button").filter({ hasText: id }).click();
}

async function smoke(page) {
  await openWorkspace(page, workspaces[0]);
  const firstRecommendations = await page.locator(".product-card h3").allTextContents();
  await page.getByLabel("Sort by").selectOption("price");
  const prices = await page.locator(".product-copy > p").allTextContents();
  const numbers = prices.map((line) => Number(line.split("£")[1].replace(/[^\d.]/g, "")));
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  await page.getByLabel("Sort by").selectOption("rank");
  await searchCustomer(page, /^Customer ID,/, "12348");
  await page.getByRole("heading", { name: "Recommended for 12348" }).waitFor();
  await page.locator(".product-card").first().waitFor();
  assert.notDeepEqual(await page.locator(".product-card h3").allTextContents(), firstRecommendations);
  await page.locator(".product-card-button").first().click();
  const drawer = page.getByRole("dialog");
  await drawer.waitFor();
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  await page.locator(".product-card-button").first().click();
  await drawer.getByRole("button", { name: "Explore product relationships" }).click();
  await page.getByRole("heading", { name: /Explore purchasing relationships/ }).waitFor();
  assert.match(page.url(), /customer=12348.*product=|product=.*customer=12348/);
  await page.goBack();
  await page.getByRole("heading", { name: "Recommended for 12348" }).waitFor();
  await page.goForward();
  await page.getByRole("heading", { name: /Explore purchasing relationships/ }).waitFor();

  await openWorkspace(page, workspaces[1]);
  assert.equal(await page.locator(".recharts-scatter-symbol").count(), 5853);
  await page.getByRole("button", { name: "Noise / Unassigned" }).click();
  assert.equal(await page.locator(".recharts-scatter-symbol").count(), 198);
  const point = page.locator(".recharts-scatter-symbol path").first();
  await point.hover({ force: true });
  await page.locator(".chart-tooltip").waitFor();
  await point.click({ force: true });
  await page.waitForURL(/customer=\d+/);
  await page.getByRole("button", { name: "Compare configurations" }).click();
  await page.getByRole("region", { name: "Historical tuning results" }).waitFor();
  const tuning = page.locator(".config-panel select");
  await tuning.selectOption("0.6-25");
  await page.getByText("Undefined for one cluster", { exact: true }).first().waitFor();
  const exportEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  assert.equal((await exportEvent).suggestedFilename(), "shopsense-segment-profiles.csv");
  await searchCustomer(page, /^Find a plotted customer,/, "12346");
  await page.getByRole("button", { name: /View customer profile/ }).click();
  await page.getByRole("heading", { name: "Noise / Unassigned" }).waitFor();
  await page.locator(".purchase-history tbody tr").first().waitFor();
  assert.equal(await page.locator(".identity-band h2").innerText(), "12346");
  await page.locator(".purchase-history").getByRole("button", { name: "Next" }).click();
  await page.locator(".purchase-history .page-controls").getByText(/13–/).waitFor();
  await searchCustomer(page, /^Comparison customer,/, "12347");
  await page.getByText("Differences are calculated as 12346 minus 12347.").waitFor();
  await page.locator(".purchase-history tbody button").first().click();
  await page.getByRole("heading", { name: /Explore purchasing relationships/ }).waitFor();

  const search = page.getByRole("textbox", { name: "Search product code or description" });
  await search.fill("10080");
  await page.getByRole("button", { name: /10080.*GROOVY CACTUS/ }).click();
  await page.locator(".focus-header").getByText("Outside the trained candidate index", { exact: false }).waitFor();
  await page.getByRole("heading", { name: "Products with shared buyers" }).waitFor();
  await page.locator(".network-node").first().focus();
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.searchParams.get("product") !== "10080");
  await openWorkspace(page, workspaces[4]);
  await page.getByText("Popularity baseline", { exact: true }).first().waitFor();
  await page.getByLabel("Tuning sample min_samples").selectOption("8");
  assert.equal(await page.title(), "ShopSense AI | Model Intelligence");
  assert.equal(await page.locator("link[rel='apple-touch-icon']").count(), 1);
  const iconLocation = await page.locator("link[rel='apple-touch-icon']").evaluate((link) => link.href);
  for (const icon of ["/favicon.svg", "/favicon.ico", "/favicon.png", "/apple-touch-icon.png"]) {
    const response = await page.request.get(new URL(icon.slice(1), iconLocation).href);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-type"], /image/);
  }
}

async function checkRecovery(browser) {
  const page = await browser.newPage();
  let releaseFirstResponse;
  const firstResponse = new Promise((resolve) => { releaseFirstResponse = resolve; });
  let attempts = 0;
  await page.route("**/api/v1/dashboard/summary", async (route) => {
    if (++attempts === 1) {
      await firstResponse;
      await route.fulfill({
        status: 503, contentType: "application/json",
        headers: { "access-control-allow-origin": new URL(base).origin },
        body: '{"detail":"Historical service temporarily unavailable."}',
      });
    } else {
      await route.continue();
    }
  });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("status").getByText("Connecting to the historical data service…").waitFor();
  releaseFirstResponse();
  await page.getByRole("alert").getByText("Historical service temporarily unavailable.").waitFor();
  await page.getByRole("button", { name: "Retry" }).click();
  await page.locator(".product-card").first().waitFor();
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath, headless: true, args: ["--disable-background-networking"] });
  const consoleErrors = [];
  const networkFailures = [];
  try {
    await mkdir(screenshots, { recursive: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error" || message.type() === "warning") consoleErrors.push(message.text()); });
    page.on("response", (response) => { if (response.status() >= 400) networkFailures.push(response.status() + " " + response.url()); });
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED") networkFailures.push(request.failure()?.errorText + " " + request.url());
    });
    await smoke(page);
    console.log("Verified navigation, selection, comparison, ranking, chart interactions, export, product overlap, and icons");
    for (const width of [320, 375, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width < 681 ? 844 : 1000 });
      for (const workspace of workspaces) {
        await openWorkspace(page, workspace);
        await checkLayout(page, width, workspace[0]);
      }
      console.log("Verified all five workspaces at " + width + "px");
    }
    await page.setViewportSize({ width: 320, height: 660 });
    await openWorkspace(page, workspaces[0]);
    await searchCustomer(page, /^Customer ID,/, "12346");
    await page.getByRole("heading", { name: "Recommended for 12346" }).waitFor();
    await page.locator(".product-card-button").first().click();
    const mobileDrawer = page.getByRole("dialog");
    await mobileDrawer.getByRole("button", { name: "Explore product relationships" }).scrollIntoViewIfNeeded();
    await mobileDrawer.getByRole("button", { name: "Close product details" }).click();
    await mobileDrawer.waitFor({ state: "hidden" });
    await openWorkspace(page, workspaces[2]);
    const table = page.getByRole("region", { name: "Purchase history table" });
    assert.ok(await table.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
      return element.scrollLeft > 0;
    }), "Wide purchase history table should scroll inside the mobile page");
    await page.setViewportSize({ width: 390, height: 844 });
    await openWorkspace(page, workspaces[0]);
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Close navigation" }).waitFor();
    await page.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Close navigation");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Close navigation");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Model Intelligence");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("navigation").getByRole("button", { name: "Customer Intelligence" }).click();
    await page.getByRole("heading", { name: /Behavior within/ }).waitFor();
    await page.getByRole("button", { name: "Open navigation" }).waitFor();
    await openWorkspace(page, workspaces[0]);
    await page.screenshot({ path: join(screenshots, "06-mobile-view.png"), animations: "disabled" });

    await page.setViewportSize({ width: 1440, height: 1320 });
    for (const workspace of workspaces) {
      await openWorkspace(page, workspace);
      await page.screenshot({ path: join(screenshots, workspace[3]), animations: "disabled" });
    }
    await checkRecovery(browser);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(networkFailures, []);
    console.log("Verified mobile keyboard navigation, API loading/retry, and clean browser logs; wrote six screenshots");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
