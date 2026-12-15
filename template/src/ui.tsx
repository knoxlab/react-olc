import { useState } from "react";
import { clearQuizDrafts, registerLink, href, request, message } from "./api";

const paths = {
  search: "M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  menu: "M3 5h18M3 12h18M3 19h18",
  close: "M5 5l14 14M5 19L19 5",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  back: "M21 12H3m7-7-7 7 7 7",
  book: "M12 6Q9 3 2 4v15q6-1 10 2 4-3 10-2V4q-7-1-10 2v15",
  play: "M3 4h18v14H3zM10 8l5 3-5 3zM8 21h8",
  test: "M8 5H4v17h16V5h-4M8 3h8v4H8zM8 13l3 3 5-6",
  award:
    "M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M8 15l-1 7 5-3 5 3-1-7M9 9l2 2 4-4",
  shield: "M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 11l3 3 5-5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  graph: "M3 3v18h19M8 16v-5m5 5V5m5 11V8",
  stack: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  check: "M4 12l5 5L20 6",
  circle: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  user: "M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22q0-7 9-7t9 7",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7v6m0 3v.3",
  upload: "M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      className="icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Logo() {
  return (
    <a className="brand" href="?">
      <img width="40" height="40" src="./assets/academy.svg" alt="" />
      课程学习中心
    </a>
  );
}
export function Search({ q = "" }: { q?: string }) {
  return (
    <form className="search" method="get" role="search">
      <input type="hidden" name="p" value="search" />
      <button aria-label="搜索">
        <Icon name="search" />
      </button>
      <input
        aria-label="搜索课程或讲师"
        type="search"
        name="q"
        placeholder="搜索课程 / 讲师"
        defaultValue={q}
        maxLength={100}
      />
    </form>
  );
}
export function Empty({
  children = "暂无课程",
  error = false,
  success = false,
}: {
  children?: React.ReactNode;
  error?: boolean;
  success?: boolean;
}) {
  return (
    <div
      className={success ? "empty success" : "empty"}
      role={error ? "alert" : "status"}
    >
      <Icon name={error ? "info" : success ? "check" : "book"} />
      <div>{children}</div>
      <a href={href("catalog")}>
        浏览全部课程 <Icon name="arrow" />
      </a>
    </div>
  );
}
export function Loading() {
  return (
    <p className="loading" role="status">
      正在加载…
    </p>
  );
}
const pages = {
  home: "首页",
  catalog: "课程中心",
  mine: "学习空间",
  teachers: "讲师介绍",
  help: "帮助中心",
  verify: "证书验证",
};
export function Navigation({
  page,
  username,
  back,
}: {
  page: string;
  username?: string;
  back?: string;
}) {
  const [open, toggle] = useState(false),
    [notice, set] = useState("");
  const active = ["search", "course"].includes(page)
    ? "catalog"
    : ["certificates", "records"].includes(page)
      ? "mine"
      : page;
  return (
    <header className={back ? "dark" : ""}>
      <div className="bar">
        <Logo />
        {back ? (
          <a href={back}>
            <Icon name="back" /> 返回课程
          </a>
        ) : (
          <>
            <button
              className="menu"
              aria-controls="navigation"
              aria-expanded={open}
              aria-label="导航菜单"
              onClick={() => toggle(!open)}
            >
              <Icon name={open ? "close" : "menu"} />
            </button>
            <nav
              id="navigation"
              aria-label="主导航"
              className={open ? "expanded" : ""}
            >
              {Object.entries(pages).map(([k, v]) => (
                <a
                  key={k}
                  aria-current={active === k ? "page" : undefined}
                  className={active === k ? "active" : ""}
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
              <a href={href("records")}>学习记录</a>
              <a href={href("certificates")}>我的证书</a>
              <button
                onClick={async () => {
                  try {
                    await request("/auth/frontend/logout", {});
                    clearQuizDrafts();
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
          <div className="guest-links">
            <a href={registerLink()}>注册</a>
            <a className="primary" href={href("login")}>
              <Icon name="user" />
              登录
            </a>
          </div>
        )}
      </div>
      {notice && <p role="alert">{notice}</p>}
    </header>
  );
}
export function Guide() {
  const steps = [
    ["book", "浏览课程", "按兴趣选择课程"],
    ["play", "在线学习", "按自己的节奏学习"],
    ["test", "完成考核", "提交作业与测验"],
    ["award", "获得证书", "达成结业要求后领取"],
  ] as const;
  return (
    <section className="guide">
      <h2>学习指引</h2>
      <ol>
        {steps.map(([icon, title, description]) => (
          <li key={icon}>
            <span className="tile">
              <Icon name={icon} />
            </span>
            <div>
              <b>{title}</b>
              <small>{description}</small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <Logo />
        <nav aria-label="页脚">
          <a href={href("catalog")}>课程中心</a>
          <a href={href("mine")}>学习空间</a>
          <a href={href("help")}>帮助中心</a>
          <a href={href("verify")}>证书验证</a>
        </nav>
      </div>
    </footer>
  );
}
