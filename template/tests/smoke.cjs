const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 880 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", console.error);
    page.on("response", (r) => {
      if (r.status() >= 400) console.error(r.status(), r.url());
    });
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text());
    });
    const goto = async (route, text) => {
      await page.goto("http://127.0.0.1:5187/?p=" + route);
      await page.getByText(text, { exact: false }).first().waitFor();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        route,
      );
      console.log("OK", route);
    };
    await goto("home", "按分类浏览");
    await page.screenshot({
      path: require("node:os").tmpdir() + "/olc-home.png",
    });
    await goto("catalog", "学科分类");
    await goto("search&q=SQL", "共 1 门课程");
    await goto("course/c0", "章节目录");
    await goto("learn/c0/l0", "标记完成");
    await page.getByRole("button", { name: "标记完成" }).click();
    await page.getByText("已标记完成").waitFor();
    await goto("mine", "待办事项");
    await goto("quiz/c0/task0", "开始作答");
    await page.getByText("开始作答").click();
    await page.getByText("HAVING").click();
    await page.reload();
    const selected = page.getByRole("radio", { name: "HAVING" });
    await selected.waitFor();
    assert.ok(await selected.isChecked());
    page.on("dialog", (d) => d.accept());
    await page.getByText("交卷并查看结果").click();
    await page.getByText("演示交卷成功", { exact: false }).waitFor();
    assert.equal(
      await page.evaluate(() =>
        Object.keys(sessionStorage).some((k) => k.startsWith("olc:quiz:")),
      ),
      false,
    );
    await goto("assignment/c0/task1", "作业要求");
    await page.locator("textarea").fill("预览测试");
    // A previous run may already have rendered a matching submission in history.
    await Promise.all([
      page.waitForEvent("load"),
      page.getByText("提交作业").click(),
    ]);
    await page.getByText("演示提交成功", { exact: false }).first().waitFor();
    await goto("records", "成绩单");
    await goto("certificates", "下载 PDF");
    await goto("verify", "输入证书编号");
    for (const number of ["DEMO-01", "INVALID"]) {
      await page.locator("[name=number]").fill(number);
      await page.getByRole("button", { name: "验证", exact: true }).click();
      await page
        .getByText(number === "DEMO-01" ? "证书有效" : "不可验证", {
          exact: false,
        })
        .last()
        .waitFor();
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await goto("home", "按分类浏览");
    await page.getByRole("button", { name: "导航菜单" }).click();
    await page
      .locator("#navigation")
      .getByText("证书验证", { exact: true })
      .waitFor();
    await page.screenshot({
      path: require("node:os").tmpdir() + "/olc-mobile.png",
    });
    await goto("catalog", "学科分类");
    await goto("course/c0", "章节目录");
    await goto("learn/c0/l0", "标记完成");
  } finally {
    await browser.close();
  }
})();
