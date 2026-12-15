import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { courses } from "./fixtures.mjs";
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
after(() => server.close());
const { selectCourses } = await server.ssrLoadModule("/src/catalog.tsx");
const { mapCatalog, safeUrl } = await server.ssrLoadModule("/src/api.ts");
const { render, sitemap } = await server.ssrLoadModule("/src/render.tsx");
const template = readFileSync("index.html", "utf8"),
  base = "https://test.invalid/";
test("组合筛选与分页", () => {
  assert.equal(
    selectCourses(
      courses,
      new URLSearchParams("q=sql&tag=Excel&subject=计算机与编程&level=中级"),
    ).total,
    1,
  );
  assert.equal(
    selectCourses(Array(40).fill(courses[0]), new URLSearchParams("page=2"))
      .results.length,
    20,
  );
  assert.equal(
    selectCourses(courses, new URLSearchParams("status=在学")).total,
    0,
  );
});
test("章节按引用顺序解析，缺失引用不可见", () => {
  const [c] = mapCatalog(
    [
      {
        fields: {
          chapters: [
            { chapter_s: "2" },
            { chapter_s: "3" },
            { chapter_s: "1" },
          ],
        },
      },
    ],
    [],
    [{ id: "1" }, { id: "2" }],
  );
  assert.deepEqual(
    c.chapters.map((x) => x.id),
    ["2", "1"],
  );
  assert.equal(safeUrl("javascript:alert(1)"), undefined);
});
test("SSR 仅允许显式公开数据，防止脚本闭合及受限课程泄露", () => {
  const feed = [
    { ...courses[0], title: "</script><script>alert(1)</script>" },
    { ...courses[1], public: false },
  ];
  const { html } = render(template, base, "?p=course/c0", feed);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /canonical/);
  assert.doesNotMatch(html, /<script>alert|Python/);
  assert.equal(render(template, base, "?p=course/c1", feed).status, 404);
  assert.doesNotMatch(sitemap(base, feed), /c1/);
});
test("个人页、搜索和证书验证禁用索引", () => {
  for (const route of [
    "mine",
    "verify",
    "records",
    "search",
    "certificates",
    "quiz/c0/task0",
  ])
    assert.match(
      render(template, base, "?p=" + route, courses).html,
      /noindex,follow/,
    );
});
test("HTTP 站点缺少 randomUUID 时仍可生成事件标识", async () => {
  const { eventId } = await server.ssrLoadModule("/src/api.ts");
  const original = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
  Object.defineProperty(crypto, "randomUUID", {
    value: undefined,
    configurable: true,
  });
  try {
    const id = eventId();
    assert.match(
      id,
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
    assert.notEqual(id, eventId());
  } finally {
    if (original) Object.defineProperty(crypto, "randomUUID", original);
    else delete crypto.randomUUID;
  }
});

test("空站 SSR 保留品牌、课程预告、指引与登录入口", () => {
  const { html } = render(template, base, "/", []);
  for (const text of [
    "academy.svg",
    "study.svg",
    "soon.svg",
    "登录学习",
    "课程即将上线",
    "学习指引",
    "证书验证",
  ])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /推荐课程|最新上线|学习进度已上报/);
});
test("推荐与最新分区展示不同课程，分类计数按顶级学科汇总", () => {
  const { html } = render(template, base, "/", courses);
  assert.doesNotMatch(html, /课程即将上线/);
  assert.match(html, /3 门课程/);
  for (const c of courses)
    assert.equal(
      html.split('href="?p=course%2F' + c.id + '"').length - 1,
      1,
      c.title,
    );
});

test("不存在的路径和课程显示 404 且不泄漏课程", () => {
  for (const url of ["missing/path", "?p=unknown", "?p=course/missing"]) {
    const { status, html } = render(template, base, url, courses);
    assert.equal(status, 404);
    assert.match(html, /404 · 页面不存在/);
    assert.match(html, /noindex/);
    assert.doesNotMatch(html, /application\/ld\+json|Python/);
  }
});

test("注册入口不索引，登录与注册均保留原目标", () => {
  const { html, status } = render(
    template,
    base,
    "?p=login&mode=register&next=%3Fp%3Dmine",
    [],
  );
  assert.equal(status, 200);
  assert.match(html, /会员注册/);
  assert.match(html, /noindex,follow/);
  assert.match(html, /href="\?p=login&amp;next=%3Fp%3Dmine"/);
  const login = render(template, base, "?p=login&next=%3Fp%3Dmine", []).html;
  assert.match(login, /mode=register&amp;next=%3Fp%3Dmine/);
});
