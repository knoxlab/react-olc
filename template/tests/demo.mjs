// Loopback-only preview. No production connection, real credentials or persistence.
import { createServer } from "vite";
import { courses } from "./fixtures.mjs";
process.env.VITE_CATALOG = "learning";
process.env.VITE_SITE_ID = "preview";
const pendingMembers = new Set();
const space = {
  courses: courses.slice(0, 2).map((c) => ({
    id: c.id,
    progress: 33,
    chapter: "l0",
    done: ["l0"],
    last: "昨天学习",
    enrolled: true,
    completed: false,
    favorite: false,
  })),
  hours: 28.5,
  tasks: ["quiz", "assignment"].map((kind, i) => ({
    kind,
    id: "task" + i,
    course: "c0",
    title: ["数据分析基础测验", "数据分析实战报告"][i],
    due: "2027-03-01",
  })),
  grades: [{ title: "课程导读", score: 96, status: "通过" }],
  certificates: [
    {
      title: "数据分析基础",
      number: "DEMO-01",
      date: "2026-11-20",
      issuer: "课程学习中心",
      revoked: false,
      pdf: "/preview.pdf",
    },
  ],
};
const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-demo",
  server: { host: "127.0.0.1", port: 5187, strictPort: true },
  plugins: [
    {
      name: "preview",
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url, "http://localhost");
          if (url.pathname === "/preview.pdf") {
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            return res.end("本地演示不签发真实证书。");
          }
          if (!url.pathname.startsWith("/api/")) return next();
          const p = url.pathname.split("/learning").pop();
          const send = (x) => {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(x));
          };
          const logged = !req.headers.cookie?.includes("demo=out");
          if (p.endsWith("/auth/me"))
            return send({
              authenticated: logged,
              loginMode: "FRONTEND",
              username: "李华 · 演示",
            });
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const data = req.headers["content-type"]?.includes("application/json")
            ? JSON.parse(raw)
            : {};
          if (p.endsWith("/login") && pendingMembers.has(data.username)) {
            res.statusCode = 403;
            return send({ message: "账号正在审核，通过后即可登录" });
          }
          if (p.endsWith("/logout") || p.endsWith("/login")) {
            res.setHeader(
              "Set-Cookie",
              "demo=" + (p.endsWith("/logout") ? "out" : "in") + "; Path=/",
            );
            return send(
              p.endsWith("/login")
                ? { authenticated: true, loginMode: "FRONTEND" }
                : {},
            );
          }
          if (p === "/catalog") return send(courses);
          if (p === "/me") return send(space);
          if (p.endsWith("/member-registration")) {
            const review = process.env.OLC_DEMO_REVIEW === "1";
            if (req.method === "GET")
              return send({
                siteKey: "react-olc",
                approval: review ? "REVIEW" : "AUTO",
                fields: [
                  {
                    code: "displayName_s",
                    name: "显示名",
                    fieldType: "STRING",
                    required: true,
                  },
                  {
                    code: "email_s",
                    name: "邮箱",
                    fieldType: "STRING",
                    required: false,
                  },
                  {
                    code: "phone_s",
                    name: "电话",
                    fieldType: "STRING",
                    required: false,
                  },
                ],
              });
            if (review) pendingMembers.add(data.username);
            return send({
              username: data.username,
              status: review ? "PENDING" : "ACTIVE",
              autoLogin: !review,
            });
          }
          if (p === "/verify")
            return send(
              data.number === "DEMO-01"
                ? {
                    status: "VALID",
                    maskedName: "李*",
                    course: courses[0].title,
                    issuer: "课程学习中心",
                    date: "2026-11-20",
                  }
                : { status: "INVALID" },
            );
          const [, , id, , item] = p.split("/");
          let s = space.courses.find((c) => c.id === id);
          if (!s && id) {
            s = {
              id,
              progress: 0,
              chapter: "l0",
              done: [],
              last: "刚刚",
              enrolled: false,
              completed: false,
            };
            space.courses.push(s);
          }
          if (p.endsWith("/enroll")) s.enrolled = true;
          if (p.endsWith("/favorite")) s.favorite = data.active;
          if (p.endsWith("/complete")) {
            if (!s.done.includes(item)) s.done.push(item);
            s.progress = Math.round((s.done.length * 100) / 3);
          }
          if (p.includes("/chapters/"))
            return send({
              body: "本地预览 · 本节将介绍学习目标与实践方法。请在学习完成后标记完成。",
              completion: "手动",
            });
          if (p.endsWith("/attempts"))
            return send({
              id: "try1",
              serverTime: new Date().toISOString(),
              deadline: new Date(Date.now() + 1800000).toISOString(),
              questions: [
                {
                  id: "one",
                  stem: "在 SQL 中，用于对分组后的结果进行筛选的子句是哪一项？",
                  kind: "单选",
                  options: ["WHERE", "HAVING", "GROUP BY", "ORDER BY"],
                  points: 100,
                },
              ],
            });
          if (p.endsWith("/submit"))
            return send({ status: "演示交卷成功，等待判分" });
          if (p.includes("/assignments/")) {
            if (p.endsWith("/submissions")) {
              history.push({ date: "刚刚", status: "演示提交成功，待批改" });
              return send({});
            }
            return send({
              title: "数据分析实战报告",
              description:
                "选取一组公开数据，说明清洗过程、查询方法和主要结论。",
              deadline: "2027-03-01T00:00:00Z",
              formats: [".pdf", ".docx", ".zip"],
              maxMB: 20,
              allowed: true,
              history,
            });
          }
          send({});
        });
      },
    },
  ],
});
const history = [];
await server.listen();
server.printUrls();
