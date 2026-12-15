const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    let user = "learner-A",
      id = "attempt-A",
      status = 200;
    const startKeys = [],
      submissions = [];
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.route("**/auth/me", (route) =>
      route.fulfill({
        json: { authenticated: !!user, username: user, loginMode: "FRONTEND" },
      }),
    );
    await page.route("**/attempts", (route) => {
      startKeys.push(route.request().headers()["idempotency-key"]);
      return route.fulfill({
        status,
        json: {
          id,
          serverTime: new Date().toISOString(),
          deadline: new Date(Date.now() + 60000).toISOString(),
          questions: [
            {
              id: "multiple",
              stem: "多选题",
              kind: "多选",
              points: 60,
              options: ["甲", "乙", "丙"],
            },
            { id: "text", stem: "简答题", kind: "简答", points: 40 },
          ],
        },
      });
    });
    await page.route("**/attempts/*/submit", (route) => {
      submissions.push({
        key: route.request().headers()["idempotency-key"],
        answers: route.request().postDataJSON().answers,
      });
      return route.fulfill({
        status: submissions.length === 1 ? 503 : 200,
        json: { status: "成功" },
      });
    });
    const draft = () =>
      page.evaluate(() => {
        const k = Object.keys(sessionStorage).find((k) =>
          k.startsWith("olc:quiz:"),
        );
        return k ? JSON.parse(sessionStorage.getItem(k)) : null;
      });
    const start = page.getByText("开始作答", { exact: true });
    const check = (option) => page.getByRole("checkbox", { name: option });
    const submit = page.getByText("交卷并查看结果");
    const answer = page.getByLabel("作答", { exact: true });
    await page.goto("http://127.0.0.1:5187/?p=quiz/c0/task0");
    await start.click();
    await check("甲").check();
    await check("丙").check();
    await page.getByText("下一题").click();
    await answer.fill("保留换行\n以及中文");
    const first = await draft();
    await page.reload();
    await answer.waitFor();
    assert.equal(await answer.inputValue(), "保留换行\n以及中文");
    assert.equal((await draft()).end, first.end);
    assert.ok(startKeys[0]);
    assert.equal(startKeys[1], startKeys[0]);
    await page.getByText("上一题").click();
    assert.ok(
      (await check("甲").isChecked()) &&
        (await check("丙").isChecked()) &&
        !(await check("乙").isChecked()),
    );
    await submit.click();
    await page.getByText(/服务暂不可用/).waitFor();
    await page.reload();
    await submit.click();
    await page.getByText(/已交卷/).waitFor();
    assert.deepEqual(submissions[0], {
      key: first.submitKey,
      answers: { multiple: ["甲", "丙"], text: ["保留换行\n以及中文"] },
    });
    assert.deepEqual(submissions[0], submissions[1]);
    assert.equal(await draft(), null);
    console.log("OK 多选、简答、题号、截止时间与交卷重试");
    await page.reload();
    await start.click();
    await check("乙").check();
    user = "learner-B";
    await page.reload();
    await start.waitFor();
    user = "learner-A";
    await page.reload();
    await check("乙").waitFor();
    assert.ok(await check("乙").isChecked());
    id = "attempt-B";
    await page.reload();
    await check("乙").waitFor();
    assert.ok(!(await check("乙").isChecked()));
    await check("甲").check();
    status = 409;
    await page.reload();
    await start.waitFor();
    assert.equal(await draft(), null);
    console.log("OK 用户与答卷隔离、失效草稿清理");
    user = "";
    await page.goto("http://127.0.0.1:5187/?p=verify");
    await page.getByLabel("证书编号").fill("DEMO-01");
    await page.getByRole("button", { name: "验证", exact: true }).click();
    await page
      .getByText(/证书有效/)
      .last()
      .waitFor();
    console.log("OK 未登录访客验证");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
