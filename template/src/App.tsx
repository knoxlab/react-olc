import { useState } from "react";
import {
  type Course,
  type Space,
  enc,
  href,
  lms,
  request,
  message,
  safeUrl,
  Failure,
} from "./api";
import { Home, Catalog, Detail, Empty, Search, Card } from "./catalog";
import { Learn, Quiz, Assignment } from "./learning";
export type Props = {
  params: URLSearchParams;
  list: Course[];
  username?: string;
  space?: Space;
  error?: string;
};

function Verify({ number }: { number: string }) {
  const [result, set] = useState<{
      valid: boolean;
      maskedName: string;
      course: string;
      issuer: string;
      date: string;
    }>(),
    [status, note] = useState(""),
    [busy, lock] = useState(false);
  return (
    <main className="center">
      <h1>证书验证</h1>
      <p>输入证书编号，验证证书有效性</p>
      <form
        className="between"
        onSubmit={async (e) => {
          e.preventDefault();
          set(undefined);
          lock(true);
          note("正在验证…");
          const number = String(
            new FormData(e.currentTarget).get("number"),
          ).trim();
          try {
            const r = await request<{
              status: string;
              maskedName: string;
              course: string;
              issuer: string;
              date: string;
            }>(lms() + "/verify", { number });
            if (r.status === "VALID") {
              set({ ...r, valid: true });
              note("");
            } else note("不可验证");
          } catch (e) {
            note(
              e instanceof Failure && [404, 410].includes(e.status)
                ? "不可验证"
                : message(e),
            );
          } finally {
            lock(false);
          }
        }}
      >
        <input
          name="number"
          aria-label="证书编号"
          defaultValue={number}
          placeholder="请输入证书编号"
          required
          pattern=".*\S.*"
          maxLength={128}
          onChange={() => {
            set(undefined);
            note("");
          }}
          disabled={busy}
        />
        <button disabled={busy} className="primary">
          验证
        </button>
      </form>
      <p>仅展示脱敏信息。请勿频繁查询。</p>
      <div role="status">
        {status}
        {result && (
          <div className="box">
            <h2>✓ 证书有效</h2>
            <p>学员姓名　{result.maskedName}</p>
            <p>课程名称　{result.course}</p>
            <p>签发机构　{result.issuer}</p>
            <p>签发时间　{result.date}</p>
          </div>
        )}
      </div>
    </main>
  );
}
function Login({ next }: { next: string }) {
  const [error, set] = useState("");
  return (
    <main className="center">
      <h1>会员登录</h1>
      <form
        className="box"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          try {
            await request("/auth/frontend/login", {
              username: form.get("username"),
              password: form.get("password"),
              siteKey: import.meta.env.VITE_SITE_KEY || "react-olc",
            });
            location.replace(next.startsWith("?") ? next : href("mine"));
          } catch (e) {
            set(
              e instanceof Failure && e.status === 401
                ? "用户名或密码错误"
                : message(e),
            );
          }
        }}
      >
        <label>
          会员账号
          <input name="username" required autoComplete="username" />
        </label>
        <label>
          密码
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button className="primary">登录</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
function My({
  space,
  list,
  page,
}: {
  space: Space;
  list: Course[];
  page: string;
}) {
  const [filter, choose] = useState("在学课程");
  const done = space.courses.filter((s) => s.completed).length;
  const grades = space.grades.filter((g) => typeof g.score === "number");
  if (page === "certificates")
    return (
      <main className="wrap">
        <h1>我的证书</h1>
        <a href={href("verify")}>验证证书 →</a>
        <section className="grid">
          {space.certificates.map((c) => (
            <div key={c.number} className="box">
              {c.preview && (
                <img
                  className="cover"
                  alt="证书预览"
                  src={safeUrl(c.preview)}
                />
              )}
              <h3>{c.title} · 结业证书</h3>
              <p>证书编号　{c.number}</p>
              <p>
                {c.date}　{c.issuer}
              </p>
              {c.revoked ? (
                <strong className="danger">已撤销</strong>
              ) : (
                <>
                  <a className="primary" href={safeUrl(c.pdf)} download>
                    下载 PDF
                  </a>{" "}
                  <a href={href("verify") + "&number=" + enc(c.number)}>
                    在线验证
                  </a>
                </>
              )}
            </div>
          ))}
        </section>
        {!space.certificates.length && <Empty>暂无证书</Empty>}
      </main>
    );
  const visible = space.courses.filter((s) =>
    filter === "已收藏"
      ? s.favorite
      : s.enrolled && s.completed === (filter === "已完成"),
  );
  return (
    <main className="wrap">
      <h1>{page === "records" ? "学习记录" : "我的学习"}</h1>
      <nav>
        <a href={href("mine")}>我的课程</a>
        <a href={href("records")}>学习记录</a>
        <a href={href("certificates")}>我的证书</a>
      </nav>
      <section className="muted between">
        <b>
          {space.courses.filter((s) => s.enrolled && !s.completed).length}{" "}
          门在学
        </b>
        <b>累计 {space.hours} h</b>
        <b>已完成 {done} 门</b>
        <b>{space.certificates.filter((c) => !c.revoked).length} 张证书</b>
      </section>
      {page === "records" ? (
        <>
          <h2>
            成绩单　
            <small>
              平均分{" "}
              {grades.length
                ? (
                    grades.reduce((a, g) => a + g.score, 0) / grades.length
                  ).toFixed(1)
                : "—"}
            </small>
          </h2>
          <table>
            <thead>
              <tr>
                <th>课程 / 考核项</th>
                <th>成绩</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {space.grades.map((g, i) => (
                <tr key={i}>
                  <td>{g.title}</td>
                  <td>{g.score ?? "—"}</td>
                  <td>{g.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!space.grades.length && <Empty>暂无成绩</Empty>}
        </>
      ) : (
        <div className="sidebar">
          <section className="rows">
            {["在学课程", "已完成", "已收藏"].map((t) => (
              <button
                key={t}
                className={filter === t ? "selected" : ""}
                onClick={() => choose(t)}
              >
                {t}
              </button>
            ))}
            {visible.map((s) => {
              const c = list.find((x) => x.id === s.id);
              return c ? (
                <Card c={c} s={s} key={s.id} />
              ) : (
                <p key={s.id}>课程已下架或不可访问</p>
              );
            })}
            {!visible.length && <Empty />}
          </section>
          <aside>
            <h3>待办事项</h3>
            {space.tasks.map((t) => (
              <a
                key={t.id}
                className="box"
                href={href([t.kind, t.course, t.id].join("/"))}
              >
                <small>{t.kind === "quiz" ? "测验" : "作业"}</small>
                <h3>{t.title}</h3>
                <p>截止 {t.due}</p>前往完成 →
              </a>
            ))}
            {!space.tasks.length && "暂无待办"}
          </aside>
        </div>
      )}
    </main>
  );
}
export function App({ params, list, username, space, error }: Props) {
  const [page, id, item] = (params.get("p") || "home").split("/");
  const c = list.find((x) => x.id === id),
    s = space?.courses.find((x) => x.id === id);
  const login = href("login") + "&next=" + enc("?" + params);
  const dark = ["learn", "quiz", "assignment"].includes(page);
  const [open, toggle] = useState(false);
  const [notice, set] = useState("");
  function body() {
    if (error)
      return (
        <Empty>
          {error} <button onClick={() => location.reload()}>重新加载</button>
        </Empty>
      );
    switch (page) {
      case "home":
        return <Home list={list} space={space} />;
      case "catalog":
      case "search":
        return <Catalog list={list} params={params} space={space} />;
      case "course":
        if (c) return <Detail c={c} s={s} login={username ? "" : login} />;
        break;
      case "verify":
        return <Verify number={params.get("number") || ""} />;
      case "login":
        return <Login next={params.get("next") || ""} />;
      case "help":
        return (
          <main className="wrap">
            <h1>帮助中心</h1>
            <h2>如何开始学习？</h2>
            <p>
              使用站点会员账号登录，在课程详情选择「立即选课」。从「我的学习」继续上次的章节或完成待办。
            </p>
            <h2>如何获取证书？</h2>
            <p>
              按课程要求完成学习和考核，结业后进入「我的证书」下载。可凭证书编号在线验证。
            </p>
          </main>
        );
      case "teachers":
        return (
          <main className="wrap">
            <h1>讲师介绍</h1>
            {[...new Set(list.flatMap((x) => x.teachers))].map((t) => (
              <a className="box" key={t} href={href("search") + "&q=" + enc(t)}>
                <b>{t}</b>
                <p>
                  {
                    list
                      .flatMap((c) => c.profiles || [])
                      .find((p) => p.name === t)?.bio
                  }
                </p>
                查看所授课程 →
              </a>
            ))}
          </main>
        );
      case "mine":
      case "records":
      case "certificates":
      case "learn":
      case "quiz":
      case "assignment":
        if (
          !username &&
          !(page === "learn" && c?.chapters.find((x) => x.id === item)?.trial)
        )
          return <Login next={"?" + params} />;
        if (page === "learn" && c) return <Learn c={c} id={item} s={s} />;
        if (page === "quiz" && item)
          return (
            <Quiz
              path={
                lms() +
                "/courses/" +
                enc(id) +
                "/quizzes/" +
                enc(item) +
                "/attempts"
              }
            />
          );
        if (page === "assignment" && item)
          return (
            <Assignment
              path={lms() + "/courses/" + enc(id) + "/assignments/" + enc(item)}
            />
          );
        if (space && ["mine", "records", "certificates"].includes(page))
          return <My list={list} space={space} page={page} />;
        break;
    }
    return <Empty>页面不存在或内容已下架</Empty>;
  }
  return (
    <>
      <header className={dark ? "dark" : ""}>
        <div className="bar">
          <a className="brand" href="?">
            课程学习中心
          </a>
          {dark ? (
            <a href={c ? href("course/" + c.id) : href("mine")}>← 返回课程</a>
          ) : (
            <>
              <button
                className="menu"
                aria-expanded={open}
                aria-label="导航菜单"
                onClick={() => toggle(!open)}
              >
                ☰
              </button>
              <nav className={open ? "expanded" : ""}>
                {Object.entries({
                  home: "首页",
                  catalog: "课程中心",
                  mine: "学习空间",
                  teachers: "讲师介绍",
                  help: "帮助中心",
                  verify: "证书验证",
                }).map(([k, v]) => (
                  <a
                    key={k}
                    className={page === k ? "active" : ""}
                    href={href(k)}
                  >
                    {v}
                  </a>
                ))}
              </nav>
              <Search />
            </>
          )}
          {username ? (
            <details>
              <summary aria-label="会员菜单">{username.slice(0, 1)}</summary>
              <div className="box">
                <a href={href("mine")}>我的学习</a>
                <a href={href("certificates")}>我的证书</a>
                <button
                  onClick={async () => {
                    try {
                      await request("/auth/frontend/logout", {});
                      location.replace("?");
                    } catch (e) {
                      set(message(e));
                    }
                  }}
                >
                  退出登录
                </button>
              </div>
            </details>
          ) : (
            <a className="primary" href={href("login")}>
              登录
            </a>
          )}
        </div>
      </header>
      {notice && <p role="alert">{notice}</p>}
      {body()}
    </>
  );
}
