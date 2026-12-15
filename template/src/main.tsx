import { Loading } from "./ui";
import { createRoot } from "react-dom/client";
import { App, type Props } from "./App";
import { catalog, request, lms, message, site } from "./api";
import "./theme.css";
const root = createRoot(document.getElementById("root")!);
const params = new URLSearchParams(location.search);
const page = (params.get("p") || "home").split("/")[0];
const props: Props = { params, list: [] };
async function boot() {
  if (!document.getElementById("root")?.hasChildNodes())
    root.render(<Loading />);
  try {
    const auth = await request<{
      authenticated: boolean;
      username: string;
      loginMode: string;
    }>("/auth/me").catch(() => null);
    if (auth?.authenticated && auth.loginMode === "FRONTEND")
      props.username = auth.username;
    if (
      ![
        "help",
        "verify",
        "login",
        "quiz",
        "assignment",
        "records",
        "certificates",
      ].includes(page)
    ) {
      if (!site()) props.error = "尚未绑定站点，请配置 PowerCMS 站点 ID";
      else props.list = await catalog();
    }
    if (
      props.username &&
      [
        "home",
        "course",
        "catalog",
        "search",
        "mine",
        "records",
        "certificates",
        "learn",
      ].includes(page)
    ) {
      try {
        props.space = await request(lms() + "/me");
      } catch (e) {
        if (["mine", "records", "certificates"].includes(page)) throw e;
      }
    }
  } catch (e) {
    props.error = message(e);
  }
  root.render(<App {...props} />);
  document.title =
    (props.list.find((x) => "course/" + x.id === params.get("p"))?.title ||
      (
        {
          login: params.get("mode") === "register" ? "会员注册" : "会员登录",
          help: "帮助中心",
          teachers: "讲师介绍",
          learn: "章节学习",
          quiz: "章节测验",
          assignment: "作业提交",
          mine: "我的学习",
          records: "学习记录",
          certificates: "我的证书",
          verify: "证书验证",
          catalog: params.get("subject")
            ? params.get("subject") + " · 课程中心"
            : "课程中心",
          search: "课程搜索",
        } as Record<string, string>
      )[page] ||
      "首页") + " · 课程学习中心";
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
void boot();
