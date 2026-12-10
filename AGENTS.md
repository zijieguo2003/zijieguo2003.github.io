# ZijieGuo 个人主页 — 项目状态文档

> 本文件记录项目的**当前状态与关键设计决策**，供 AI 代理（Codex、Claude 等）接手时快速同步上下文。
> **每次对项目做出实质性修改后必须同步更新本文件。**
> 人类向的说明在 `README.md`，本文件偏"实现细节 + 踩过的坑"。

---

## 技术栈与线上地址

| 项 | 值 |
|---|---|
| 站点 | Jekyll（**由 GitHub Pages 原生构建**，无 `.github/workflows`、无 Gemfile） |
| 模板来源 | AcadHomepage（`rayeren/acad-homepage.github.io`，结构照搬） |
| 线上 URL | https://zijieguo2003.github.io/ |
| 仓库 | `zijieguo2003/zijieguo2003.github.io`，分支 `master` |
| 本地目录 | `D:\Dev\Projects\Sites\zijieguo2003-homepage\`（同级 `zijieguo2003.github.io\` 是别的仓库：Hugo 博客，对应 `/blog/`） |
| 构建 | 推送 `master` 后 GitHub Pages 自动重建，无本地构建能力（无 Ruby/Jekyll） |

---

## 核心设计：profile gate（公开面 + 加密档案）

未解锁时首页**只有 Education**。这不是 CSS 遮挡：

1. `_pages/about.md` 带 `profile_gate: true`，正文只有 Education 一段，`permalink: /index.html`。
2. `_includes/author-profile.html` 用 `{% unless page.profile_gate %}` 把侧栏 bio 与全部社交链接
   **从 HTML 里彻底移除**（未解锁页面源码里没有邮箱/GitHub 链接）。
3. `_includes/head/custom.html` 首屏内联脚本给 `<html>` 加 `.profile-locked`，避免解锁后闪烁；
   该 class 在 `assets/css/main.scss` 里隐藏除 "Homepage" 外的导航项、移动端菜单按钮、`.page-views`。
4. `_includes/scripts.html` 仅在 `page.profile_gate` 为真时加载 `assets/js/profile-gate.js`。
5. 解锁后由 JS 用解密结果 `innerHTML` 覆盖 `.page__content` 与 `.profile_box`。

两条解锁路径：

| 路径 | 入口 | 密钥文件 |
|---|---|---|
| 口令 | 侧栏头像 3.5 秒内连点 5 次（`attachHiddenEntrance`） | `private/passphrase.txt` |
| 私链 | `https://zijieguo2003.github.io/#profile=<token>`（`readPrivateLinkKey`） | `private/link-token.txt` |

解锁结果写入 `sessionStorage['zijie-profile-unlocked-v8']`，同会话刷新免输入。
口令与 token 都不经过服务器（token 在 URL hash 中，浏览器不会发送）。

---

## 密文格式（改动即线上失效，勿动）

```
PBKDF2-HMAC-SHA256(passphrase, salt=16B, iterations=310000) -> 32B key
AES-256-GCM(iv=12B, tagLength=128)，密文 || 16B tag，整体 base64
{ version: 1, kdf: 'PBKDF2-SHA256', iterations, salt, iv, data }
明文 = private/profile.json 的原始字节（UTF-8，无 BOM），本身是 {"contentHtml":..,"sidebarHtml":..}
```

对应实现：浏览器侧 `assets/js/profile-gate.js` 的 `decryptProfile()`；
生成侧 `scripts/profile.mjs` 的 `encryptPlaintext()` / `decryptPayload()`。

---

## 工具链

`scripts/profile.mjs`（Node，唯一入口）：

| 命令 | 作用 |
|---|---|
| `publish` | 读 `private/profile.json` → 写两个密文 + `private/private-link.txt`，并在写盘前做加密→解密自检 |
| `publish --show-secrets` | 同上，并把口令/私链打印出来 |
| `verify` | 解密两个密文，校验严格 UTF-8、含 `contentHtml`/`sidebarHtml`、与明文逐字节一致 |
| `decrypt` | 用口令解开主密文写回 `private/profile.json` |
| `rotate-passphrase` / `rotate-token` | 轮换密钥后重新发布 |

**为什么不是 PowerShell**：本机 `pwsh` 实际是 Windows PowerShell 5.1（.NET Framework 4.8），
**没有 `System.Security.Cryptography.AesGcm`**，也没装 PowerShell 7。
历史上 `tmp/encrypt-profile.ps1` 就是因此无法在本机运行而留下的死代码（已删除）。
Node 的 WebCrypto 与浏览器是同一套 API，用它才等价于线上真实路径。

---

## 密钥材料与不可提交清单

`private/`（**已 gitignore，绝不提交**）：`profile.json`（明文源）、`passphrase.txt`、
`link-token.txt`、`private-link.txt`。
`tmp/`（已 gitignore）：线上页面抓取、Chrome 调试配置、渲染沙盒、一次性脚本。

`_config.yml` 的 `exclude` 里同时排除了 `tmp`、`private`、`verify-desktop.png` 作为第二道防线
（Jekyll 默认**不会**排除 `tmp/` 这类普通目录，一旦被提交就会原样发布到线上）。

---

## 已知坑

### 1. 本机没有 PS7 / Jekyll / Ruby
`pwsh` 是 5.1；`C:\Program Files\PowerShell\7` 不存在；`ruby`/`jekyll`/`bundle` 都没有。
所以：加解密走 Node，页面验证走"离线渲染沙盒 + Chrome 无头截图"。

### 2. `_config.yml` 必须 `include: _pages`
Jekyll 默认忽略下划线开头的目录，不加这条首页就没了。`files` 同样在 include 列表里，
用来发布可下载文件（获奖证书 PDF 就放这儿）。

### 3. 注入内容的 lightbox 需要重绑
`assets/js/main.min.js` 里 `$("a[href$='.png']").addClass("image-popup").magnificPopup(...)`
只在页面加载时跑一次，而档案内容是解密后注入的，那时早已跑完。
因此 `profile-gate.js` 的 `showFullProfile()` 里调用了 `refreshImageLightbox()` 重新绑定，
否则点了缩略图只会跳到原图。

### 4. 明文里的相对路径
`contentHtml` 里的 `images/xxx.png`、`files/xxx.pdf` 是**相对首页**的（`/index.html` 同目录），
注入后解析为 `/images/...` 正确。不要写成 `{{ ... | relative_url }}`——那段 HTML 存在 JSON 里，
不经过 Liquid 处理。

### 5. `_pages/about.md` 的 Education 与密文里的 Education 是两份
公开面那份在 `_pages/about.md`（明文，未解锁可见）；
密文里的 Education 在 `private/profile.json` 的 `contentHtml` 里（解锁后覆盖显示）。
改学历信息要**两处都改**。

### 6. 早期密文的编码教训
曾怀疑旧密文的 emoji 损坏——实测（用仍有效的私链令牌解密旧密文）**并没有**，
旧密文是完全正常的 UTF-8。真正的教训只有一条：**口令丢了无法恢复**（AES-GCM 无验证器、无备份），
只能靠 `private/profile.json` 重新加密，或用仍有效的私链令牌确认可用性。

### 7. 根目录的 .md 会让 GitHub Pages 构建失败（2026-09-15 踩过）
本文件（`AGENTS.md`）和 `README.md` 正文里出现过 `{% unless page.profile_gate %}` 这类 Liquid 标签。
GitHub Pages 的 legacy Jekyll 构建会把根目录的 `.md` 当模板解析，**未闭合的 `{% unless %}` 直接导致构建失败**。
写在反引号或代码块里**也没用**——Liquid 先于 Markdown 渲染。
现象很坑：`git push` 成功、线上却一直停在旧版本（新文件 404、旧密文照旧）。

`README.md` 从一开始就在 `exclude` 里，多半是前人踩过同一个坑；`AGENTS.md` / `CLAUDE.md` / `scripts`
也已一并排除。新增根目录文档时**务必同步加进 `_config.yml` 的 `exclude`**。

定位手段（Pages API 需要鉴权，用 git 里已存的凭据即可，注意别把令牌打印出来）：

```powershell
$in = "protocol=https`nhost=github.com`n`n"
$out = $in | git credential fill 2>$null
$token = (($out | Where-Object { $_ -like 'password=*' }) -replace '^password=','')
curl.exe -sS -x http://127.0.0.1:7890 -H "Authorization: Bearer $token" `
  -H 'Accept: application/vnd.github+json' `
  'https://api.github.com/repos/zijieguo2003/zijieguo2003.github.io/pages/builds?per_page=5'
```

返回里 `status` 为 `built` / `errored` / `building`，`error.message` 只会给笼统的
`Page build failed.`——所以要么靠页面上的构建日志，要么用排除法逐项定位。

### 8. 推送/拉取在本机必须走代理，且容易中途断流
git 全局配了 `http.proxy = http://127.0.0.1:7890`（FlClash）。代理没开时表现为
`Failed to connect to github.com port 443 via 127.0.0.1`；**直连 GitHub 会被 reset**，不用试。
代理开着但仍可能中途断（`RPC failed; curl 52 schannel: server closed abruptly`，
随后 git 还会误导性地说 `Everything up-to-date`——**务必用 `git ls-remote origin refs/heads/master`
核对远端到底有没有收到**）。解法：

```bash
git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin master
```

Node 侧访问线上（`scripts/verify-live.mjs`）需要：

```powershell
$env:HTTPS_PROXY='http://127.0.0.1:7890'; $env:NODE_USE_ENV_PROXY='1'
```

---

## 验证手法（没有本地构建时的替代）

```bash
# 1) 密文 ↔ 明文 一致性（浏览器同款 WebCrypto）
node scripts/profile.mjs verify

# 1b) 线上部署验收：拉线上真实密文解密比对 + 证书资源 HEAD 检查
#     （本机需先设 $env:HTTPS_PROXY 与 $env:NODE_USE_ENV_PROXY='1'）
node scripts/verify-live.mjs

# 2) 离线渲染沙盒：把解密内容注入抓取的线上页面骨架，Chrome 无头截图
#    骨架 = tmp/live-*.html，CSS = 线上 /assets/css/main.css 的本地副本（tmp/live-main.css）
#    注意：抓到的页面里资源是绝对路径 /assets/...，且带 ?v= 缓存戳，转 file:// 前要
#    1) 去掉前导 /  2) 先删 ?v=...（先删 ?v=1 会把 ?v=1787916306 削成 "main.css787916306"）
#    截图：chrome --headless=new --window-size=1240,1300 --screenshot=out.png file:///.../awards.html
# 抓线上文件统一带 ?cb=<ticks> 缓存穿透参数，避免 CDN 缓存干扰判断
```

---

## 资源清单（与本项目强相关）

| 文件 | 说明 |
|---|---|
| `files/egolink-acmmm2026-certificate.pdf` | ACM MM 2026 EgoLink Challenge 证书原件 |
| `images/egolink-acmmm2026-certificate.png` | 1800px 预览（lightbox） |
| `images/egolink-acmmm2026-certificate-card.webp` | 900px 卡片图（39 KB，正文内嵌，PNG 兜底 `<picture>`） |
| `images/*-method.png`、`images/grpo-evolution-tree.jpg` | 论文方法图 |
| `logos/*.png` | 机构 logo（pku / njupt / ntu / teleai / meituan / aibd） |

---

## 维护约定

- 2026-10-16：网页图标换为用户提供的黄色毕业小狗，裁去外围留白以适配小尺寸；同步 ICO、16/32px PNG、Apple/Android/磁贴图标及根目录 ICO，缓存版本升级为 dog-20261016。

- 2026-10-09：用户明确偏好亮色，奖项卡片最终采用冰蓝到薄荷绿的浅色渐变、深灰蓝文字和白色半透明按钮，替代深色版本；保留紧凑布局及放大的证书。

- 2026-10-09：奖项卡片收紧至 16px 上下留白，证书列增至 320px（移动端最多 280px），预览提示改为悬停／键盘聚焦浮层；扩大深蓝到浅青绿的连续渐变，移除圆环装饰、减轻阴影，中英文共用样式。

- 2026-10-09：主页头像更换为用户提供的动漫图，中心裁切保留面部和蝴蝶，发布为 `images/avatar-anime-20261009.png`；公开配置和加密中英文侧栏同步更新。保留原始 `avatar.png` 和现有 favicon，不修改网页图标。

- 2026-10-09：用户要求放大奖项证书预览并突出本人姓名，桌面列宽从 184px 调整为 280px，手机预览从 164px 调整为 200px；卡片补充证书上的成员名单，Zijie Guo 位于首位并加粗，中英文同步，缓存升级为 v4。

- 2026-10-09：按用户提供的 DSH Transparent UI 参考，将奖项卡片改为深海蓝至青绿的多层渐变，叠加光晕、玻璃边框与半透明按钮。只调整 CSS；双语内容、证书放大与解锁流程沿用原实现。

- 2026-10-09：获奖卡片改为浅蓝底、蓝色侧边线、赛事标题／名次标签／操作链接分层布局，证书预览桌面 176px、手机 152px。中英文同步更新，缓存升级到 v3 以替换旧卡片；口令和私链不变。

- 2026-10-08：按用户确认，将 TeleAI 岗位统一为多模态算法工程师（实习），以 TeleMM 基座视觉理解能力研发为职责总述，双语同步更新简介、动态与经历。官方产品资料仅用于产品定位；个人实验数据不表述为已发布模型成绩，未确认的产品版本／上线贡献不补写。

- 2026-10-08：添加顶部中英切换按钮，localStorage `zijie-profile-language` 记忆语言。公开中文学历位于 `_pages/about.md` 的 template；私密中文正文与侧栏保存在明文源的 `contentHtmlZh` / `sidebarHtmlZh`，与英文一起加密。修改内容需同步双语。解锁缓存升级到 v2，旧会话需重新解锁，口令和私链不变。奖项卡片改为文字＋220px 证书缩略图，手机端纵向排列，支持放大。

- 2026-10-08：CCC 2023 论文预览改为用户提供的整体网络架构图 `images/ccc-network-overview.png`，沿用 16:9 contain 完整显示，并链接原图供 lightbox 放大。

- 2026-10-08：依据用户提供的两份 Vision Encoder PDF 扩充加密档案中的 TeleAI 经历，覆盖模型接入、统一评测、数据优化与后训练诊断。后续改写应区分实验结果与尚未验证的设想；附件年份与既有经历时间存在冲突，本次保留既有时间。原始 PDF 和明文不发布。

- 改内容 → 改 `private/profile.json` → `node scripts/profile.mjs publish` → `verify` → 提交推送。
- **每次实质性修改后更新本文件**（新增章节、改密文格式、换工具链、发现新坑都要写进来）。
- 不要提交 `private/` 与 `tmp/`；新增临时目录时同步更新 `.gitignore` 与 `_config.yml` 的 `exclude`。

- 2026-10-22：按本人确认补入两篇 ICLR 2027 共同一作在投研究，中英文同步，标题与摘要依据本地匿名稿；状态明确为在投而非录用。新增 private/profile.json 的 publicationRecords 供简历读取；完整档案继续作为内容主源，简历按岗位筛选。不公开上传匿名稿或完整作者表。解锁会话缓存升为 v5，密文 URL 增加版本戳。

- 2026-11-23：解锁后的双语档案采用独立的 `_sass/_unlocked-profile.scss`，以 `.profile-unlocked` 限定样式。正文用语义分区保留导航锚点，首屏展示最新研究岗位。会话缓存升至 v6。

- 2026-11-23：解锁后的身份入口移至顶栏，首屏使用双语姓名、联系方式与静态编织曲面插图。字体在本地提供，研究与论文区采用分栏版式。会话缓存升至 v7。

- 2026-11-23：全站文字优先使用本机 Anthropic Serif Web Text。本字体不含汉字，中文依次使用系统宋体类字体。字体文件不随站点分发。

- 2026-11-23：解锁首屏以程序渐变渲染，兼容静态背景、减少动态效果及手动暂停。八款配色保存在访客本地，默认冰川钴蓝（Glacier blue）。精选研究的双语文字与图像引用来自加密档案；语言重绘复用画布。

- 2026-11-27：移动精选区按研究问题、方法图、图注排列，研究图按视口选图。双语论文统一使用三级标题，顶栏优先精选、论文和经历。邀请入口支持键盘，旧会话更新为 v9。

- 2026-12-06：主页和 Hugo 博客共用 `/blog/shared/appearance.css` 与 `/blog/shared/appearance.js`。八套配色、默认冰川钴蓝、字体栈和同源语言／动效偏好从博客仓库的 `static/shared/` 更新。主页保留资源加载失败时的回退，导航提供公开博客入口。先部署博客资产，再发布主页集成。

- 2026-12-06：个人主页和技术博客的头像统一使用用户提供的眼镜企鹅。原图位于 `images/site-avatar.png`，`images/avatar-small.webp` 是同图的 192px 版本，供移动端和解锁后的中英文顶栏使用。更换头像时同步生成缩略图。博客复用原图的公开 URL。
