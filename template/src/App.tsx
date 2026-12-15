import { Guide, Footer, Icon, Empty, Navigation } from "./ui";
import { useState } from "react";
import {
  type Course,
  type Space,
  enc,
  href,
  lms,
  registerLink,
  request,
  message,
  safeUrl,
  Failure,
} from "./api";
import { Home, Catalog, Detail, Card } from "./catalog";
import { Register, signIn } from "./register";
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
    <main className="center verify">
      <span className="tile">
        <Icon name="shield" />
      </span>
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
              e instanceof Failure && e.status === 410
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
        {status && <div className="notice">{status}</div>}
        {result && (
          <div className="box verified">
            <h2>
              <Icon name="check" /> 证书有效
            </h2>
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
  const [busy, lock] = useState(false);
  const [error, set] = useState("");
  return (
    <main className="center login">
      <img alt="" src="./assets/study.svg" />
      <h1>会员登录</h1>
      <form
        className="box"
        method="post"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (busy) return;
          lock(true);
          set("");
          try {
            await signIn(
              String(form.get("username")).trim(),
              String(form.get("password")),
              next,
            );
          } catch (e) {
            set(
              e instanceof Failure && e.detail
                ? e.detail
                : e instanceof Failure && e.status === 401
                  ? "用户名或密码错误"
                  : message(e),
            );
          } finally {
            lock(false);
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
        <button disabled={busy} className="primary">
          {busy ? "正在登录…" : "登录"}
        </button>
        <p role="alert">{error}</p>
      </form>
      <p className="login-register">
        还没有账号？<a href={registerLink(next)}>立即注册</a>
      </p>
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
        <a href={href("verify")}>
          验证证书 <Icon name="arrow" />
        </a>
        <section className="grid certificates">
          {space.certificates.map((c) => (
            <div key={c.number} className="box">
              {c.preview && (
                <img
                  className="cover"
                  alt="证书预览"
                  src={safeUrl(c.preview)}
                />
              )}
              {!c.preview && (
                <div className="certificate">
                  <Icon name="award" />
                  结业证书
                </div>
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
                  <span className="valid">有效</span>{" "}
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
        <a
          aria-current={page === "mine" ? "page" : undefined}
          href={href("mine")}
        >
          我的课程
        </a>
        <a
          aria-current={page === "records" ? "page" : undefined}
          href={href("records")}
        >
          学习记录
        </a>
        <a href={href("certificates")}>我的证书</a>
      </nav>
      <section className="metrics" aria-label="学习概览">
        {(
          [
            [
              "book",
              "在学课程",
              space.courses.filter((s) => s.enrolled && !s.completed).length +
                " 门",
            ],
            ["clock", "累计学习", space.hours + " h"],
            ["test", "已完成课程", done + " 门"],
            [
              "award",
              "有效证书",
              space.certificates.filter((c) => !c.revoked).length + " 张",
            ],
          ] as const
        ).map(([icon, label, value]) => (
          <div className="box" key={label}>
            <span className="tile">
              <Icon name={icon} />
            </span>
            <div>
              <small>{label}</small>
              <b>{value}</b>
            </div>
          </div>
        ))}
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
                  <td>
                    <span className="pill">{g.status}</span>
                  </td>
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
                aria-pressed={filter === t}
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
                <p>截止 {t.due}</p>前往完成 <Icon name="arrow" />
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

  function body() {
    if (error)
      return (
        <Empty error>
          {error} <button onClick={() => location.reload()}>重新加载</button>
        </Empty>
      );
    switch (page) {
      case "home":
        return <Home username={username} list={list} space={space} />;
      case "catalog":
      case "search":
        return <Catalog list={list} params={params} space={space} />;
      case "course":
        if (c) return <Detail c={c} s={s} login={username ? "" : login} />;
        break;
      case "verify":
        return <Verify number={params.get("number") || ""} />;
      case "login":
        if (params.get("mode") === "register")
          return (
            <Register next={params.get("next") || ""} username={username} />
          );
        return <Login next={params.get("next") || ""} />;
      case "help":
        return (
          <main className="wrap">
            <h1>帮助中心</h1>
            <Guide />
            <section className="box faq">
              <h2>如何开始学习？</h2>
              <p>
                没有账号时，请先<a href={registerLink()}>注册会员</a>
                。需要审核的账号须等待管理员批准。登录后，在课程详情选择「立即选课」。从「我的学习」继续上次的章节或完成待办。
              </p>
              <h2>如何获取证书？</h2>
              <p>
                按课程要求完成学习和考核，结业后进入「我的证书」下载。可凭证书编号在线验证。
              </p>
            </section>
          </main>
        );
      case "teachers":
        return (
          <main className="wrap">
            <h1>讲师介绍</h1>
            {!list.some((c) => c.teachers.length) && (
              <Empty>暂无讲师介绍</Empty>
            )}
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
                查看所授课程 <Icon name="arrow" />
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
              username={username!}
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
    return <Empty error>页面不存在或内容已下架</Empty>;
  }
  return (
    <>
      <Navigation
        page={page}
        username={username}
        back={dark ? (c ? href("course/" + c.id) : href("mine")) : undefined}
      />
      {body()}
      {!dark && <Footer />}
    </>
  );
}
