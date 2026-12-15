const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { mkdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const output = join(require("node:os").tmpdir(), "olc-1.1.0");
mkdirSync(output, { recursive: true });
const origin = "http://127.0.0.1:5187/";
const base = "http://olc.test/powernexus/webapps/react-olc/";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(7000);
    const capture = async (name, width) => {
      await page.evaluate(() =>
        Promise.all([...document.images].map((img) => img.decode())),
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(overflow <= 0, name + " " + width + " overflow: " + overflow);
      await page.screenshot({
        path: join(output, name + "-" + width + ".png"),
        fullPage: true,
      });
    };
    // Serve the built application at the same subpath as PowerCMS without contacting a live server.
    const html = readFileSync("dist/index.html", "utf8").replace(
      "<head>",
      '<head><script>window.__POWERCMS_SITE_ID__="sample";window.__POWERCMS_API_BASE__="/powernexus/api/v1"</script>',
    );
    let failed = false;
    await page.route("http://olc.test/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === new URL(base).pathname)
        return route.fulfill({ contentType: "text/html", body: html });
      if (url.href.startsWith(base + "assets/"))
        return route.fulfill({
          path: "dist/assets/" + url.pathname.split("/").pop(),
        });
      if (url.pathname === "/powernexus/api/v1/auth/me")
        return route.fulfill({ json: { authenticated: false } });
      if (
        url.pathname ===
        "/powernexus/api/v1/delivery/sites/sample/contents/query"
      )
        return failed ? route.abort() : route.fulfill({ json: [] });
      return route.abort();
    });
    for (const width of [1440, 1280, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base);
      await page.getByText("课程即将上线").waitFor();
      assert.equal(await page.locator(".card").count(), 0);
      assert.equal(
        await page.locator("link[rel=icon]").evaluate((l) => l.href),
        base + "assets/academy.svg",
      );
      assert.equal(
        await page
          .locator(".welcome")
          .evaluate((el) => getComputedStyle(el).display),
        "grid",
      );
      assert.equal(
        await page.evaluate(
          async () =>
            (await fetch(document.querySelector("link[rel=icon]").href)).status,
        ),
        200,
      );
      await capture("empty", width);
      await page.getByText("登录学习", { exact: true }).click();
      await page.getByText("会员登录").waitFor();
      await capture("login", width);
      for (const [path, selector] of Object.entries({
        home: ".categories",
        catalog: ".results",
        course: "/c0",
        learn: "/c0/l0",
        mine: ".metrics",
        verify: ".verify",
        quiz: "/c0/task0",
        assignment: "/c0/task1",
        records: "table",
        certificates: ".certificate",
        help: ".faq",
        teachers: "main .box",
        search: "main .rows",
      })) {
        const suffix = selector.startsWith("/")
          ? selector
          : path === "search"
            ? "&q=SQL"
            : "";
        if (path === "quiz")
          await page.evaluate(() => {
            for (const k of Object.keys(sessionStorage))
              if (k.startsWith("olc:quiz:")) sessionStorage.removeItem(k);
          });
        await page.goto(origin + "?p=" + path + suffix);
        if (path === "quiz") {
          await page.getByText("开始作答").click();
          await page.locator("fieldset").waitFor();
        } else
          await page
            .locator(
              { course: "#outline", learn: "article", assignment: "textarea" }[
                path
              ] || selector,
            )
            .first()
            .waitFor();
        if (path === "learn" && width === 375) {
          await page.locator(".classroom summary").click();
          assert.equal(
            await page.locator(".classroom aside a").first().isVisible(),
            false,
          );
          await page.locator(".classroom summary").click();
        }
        if (path === "home") {
          const expected = width >= 1200 ? 4 : width === 768 ? 2 : 1;
          assert.equal(
            await page
              .locator(".home .grid:not(.categories)")
              .first()
              .evaluate(
                (e) =>
                  getComputedStyle(e).gridTemplateColumns.split(" ").length,
              ),
            expected,
          );
        }
        await capture(path, width);
      }
      console.log(width, "OK");
    }
    failed = true;
    await page.goto(base);
    await page.getByText("重新加载").waitFor();
    await capture("offline", 375);
    assert.equal(await page.locator(".welcome").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Screenshots", output);
  } finally {
    await browser.close();
  }
})();
