const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { readFileSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");
const folder = join(require("node:os").tmpdir(), "olc-register");
mkdirSync(folder, { recursive: true });
const base = "http://olc.test/powernexus/webapps/react-olc/";
const api = "/powernexus/api/v1";
const endpoint = api + "/delivery/sites/demo-site/member-registration";
const html = readFileSync("dist/index.html", "utf8").replace(
  "<head>",
  '<head><script>window.__POWERCMS_SITE_ID__="demo-site";window.__POWERCMS_SITE_KEY__="react-olc";window.__POWERCMS_API_BASE__="' +
    api +
    '"</script>',
);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let approval = "REVIEW",
      approved = false,
      logged = false,
      registered,
      duplicate = false,
      logins = 0,
      fail = false;
    const fields = [
      {
        code: "displayName_s",
        name: "显示名",
        fieldType: "STRING",
        required: true,
      },
      { code: "email_s", name: "邮箱", fieldType: "STRING", required: false },
      { code: "phone_s", name: "电话", fieldType: "STRING", required: false },
      {
        code: "interests",
        name: "兴趣",
        fieldType: "MULTI_ENUM",
        options: ["阅读", "编程"],
      },
      {
        code: "role",
        name: "职业",
        fieldType: "ENUM",
        options: ["学生", "教师"],
      },
      { code: "news", name: "订阅", fieldType: "BOOLEAN" },
    ];
    await page.route("http://olc.test/**", (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const reply = (json, status = 200) => route.fulfill({ json, status });
      if (url.pathname === new URL(base).pathname)
        return route.fulfill({ body: html, contentType: "text/html" });
      if (url.href.startsWith(base + "assets/"))
        return route.fulfill({
          path: "dist/assets/" + url.pathname.split("/").pop(),
        });
      if (url.pathname === api + "/auth/me")
        return reply({
          authenticated: logged,
          loginMode: "FRONTEND",
          username: "olc_user",
        });
      if (url.pathname === endpoint) {
        if (fail) return reply({}, 503);
        if (req.method() === "GET")
          return reply({ siteKey: "react-olc", approval, fields });
        if (duplicate) return reply({ message: "用户名已存在" }, 409);
        registered = req.postDataJSON();
        return reply({
          status: approval === "AUTO" ? "ACTIVE" : "PENDING",
          autoLogin: approval === "AUTO",
          username: registered.username,
        });
      }
      if (url.pathname === api + "/auth/frontend/login") {
        logins++;
        assert.equal(req.postDataJSON().siteKey, "react-olc");
        if (!approved)
          return reply({ message: "账号正在审核，通过后即可登录" }, 403);
        logged = true;
        return reply({ authenticated: true, loginMode: "FRONTEND" });
      }
      if (url.pathname.endsWith("/contents/query")) return reply([]);
      if (url.pathname.endsWith("/learning/me"))
        return reply({ courses: [], tasks: [], grades: [], certificates: [] });
      return reply({}, 404);
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const link = (name) => page.getByRole("link", { name, exact: true });
    const fill = async () => {
      await page.locator('[name="username"]').fill("olc_user");
      await page.locator('[name="password"]').fill("ExamplePass84");
      await page.locator('[name="confirm"]').fill("ExamplePass84");
      await page.locator('[name="profile.displayName_s"]').fill("学员甲");
    };
    const capture = async (name) => {
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        name,
      );
      await page.screenshot({
        path: join(folder, name + ".png"),
        fullPage: true,
      });
    };
    await page.goto(base + "?p=login&next=%3Fp%3Dhelp");
    await link("立即注册").click();
    await button("提交注册申请").waitFor();
    for (const width of [1440, 1280, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 880 });
      await capture("review-" + width);
    }
    await fill();
    await page.locator('[name="confirm"]').fill("x");
    await button("提交注册申请").click();
    await page.getByText(/两次输入/).waitFor();
    assert.equal(registered, undefined);
    await fill();
    await page.locator("main summary").click();
    await page.getByLabel("阅读").check();
    await page.getByLabel("编程").check();
    await page.getByLabel("职业").selectOption("教师");
    await page.getByLabel("订阅").check();
    duplicate = true;
    await button("提交注册申请").click();
    await page.getByText("用户名已存在").waitFor();
    duplicate = false;
    await button("提交注册申请").click();
    await page.getByText("注册申请已提交").waitFor();
    assert.equal(logins, 0);
    assert.deepEqual(registered.fields, {
      displayName_s: "学员甲",
      interests: ["阅读", "编程"],
      role: "教师",
      news: true,
    });
    assert.ok(!("confirm" in registered));
    await capture("pending");
    await link("返回登录").click();
    await page.locator('[name="username"]').fill("olc_user");
    await page.locator('[name="password"]').fill("ExamplePass84");
    await button("登录").click();
    await page.getByText(/正在审核/).waitFor();
    assert.ok(!logged);
    approved = true;
    await button("登录").click();
    await page.waitForURL(base + "?p=help");
    await page.getByLabel("会员菜单").waitFor();
    console.log("OK 待审、审核后登录、原页面返回、动态字段与输入校验");
    logged = false;
    approval = "AUTO";
    fail = true;
    await page.goto(base + "?p=login");
    await link("注册").click();
    await button("重新加载").waitFor();
    fail = false;
    await button("重新加载").click();
    await button("立即注册").waitFor();
    await page.setViewportSize({ width: 1280, height: 860 });
    await capture("auto");
    await fill();
    await button("立即注册").click();
    await page.waitForURL(base + "?p=home");
    await page.getByLabel("会员菜单").waitFor();
    assert.equal(logins, 3);
    logged = false;
    await page.goto(base + "?p=login&mode=register");
    await button("立即注册").waitFor();
    await fill();
    approval = "REVIEW";
    await button("立即注册").click();
    await page.getByText("注册申请已提交").waitFor();
    assert.equal(logins, 3, "按提交时的审批结果处理");
    console.log("OK 填表期间政策变更，待审账号不会触发登录");
    assert.deepEqual(errors, []);
    console.log("OK 读取失败重试、自动通过登录及响应式布局", folder);
  } finally {
    await browser.close();
  }
})();
