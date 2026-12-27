# dsh-radar · 插件雷达

> 按项目技术栈推荐 DSH 插件，本地生成分享卡片。

![雷达卡片示例](docs/preview.svg)

DeepSeek Harness 的插件数量已经很多。真正的问题不是“有没有”，而是“现在这个项目该装哪一个”。`dsh-radar` 在会话里读一下当前工作区的特征，然后从人工整理的目录里挑出 5 个插件，附上理由，并生成一张可分享的 SVG 卡片。

插件只在本地运行：不联网、不上传数据、不读取密钥、不自动安装任何东西。

> 如果它帮你省了时间，欢迎点个 ⭐ **Star**，让更多 DSH 用户看到这个项目。

## 安装

兼容 DSH `^0.3.0-rc.3`。

```bash
dsh plugin add github:hdxz-nb/dsh-radar
```

也可以下载 release 压缩包后执行 `dsh plugin add ./dsh-radar-0.5.0.tgz`。该 bundle 没有构建脚本，不需要配置 `allowBuilds`。

## 使用

### 可视化面板（v0.5.0）

输入框下方的扩展坞里会出现 **插件雷达 / Plugin Radar** 按钮。点开即可扫描当前会话的工作区，并以卡片形式查看每条推荐：理由、核验/风险/stars 标签、命中信号、安装命令一键复制、可展开的评分明细与核验日期；搜索支持中文别名（前端/数据库/容器等）、名称模糊匹配、280ms 防抖与 `/` 快捷键；底部可一键下载 SVG 卡片或复制全部安装命令；对某条推荐点「不感兴趣」会在后续扫描中降低该插件的权重，反馈只保存在浏览器 localStorage 中，仅影响本机。面板底部另有可折叠的「相关项目」区块，展示非插件条目（桌面客户端、awesome 清单）且只给纯文本提示，不提供安装命令复制。面板通过 Host 精确路由 `/api/dsh-radar/report` 与扫描引擎通信，复用同一套评分逻辑，但不会向聊天写入命令记录或 JSON，也不会自动安装任何插件；在 monorepo 中按可折叠的成员项目分组展示推荐。

### 命令与工具

在任意会话中输入 `/radar`，或让智能体调用 `radar_recommend`。

可选参数：

- `limit` — 推荐数量，1–10（默认 5）
- `language` — `zh`、`en` 或 `auto`（默认按系统语言自动判断）
- `compact` — 用简短列表代替表格
- `card` — 设为 `false` 则不生成 SVG 卡片
- `includeExperimental` — 包含标记为实验性的插件
- `includeUnverified` — 包含未核验或风险未知的插件
- `includeInstalled` — 包含当前 profile 中已安装的插件
- `search` — 按名称、仓库、理由、标签、中英文别名（如 前端、数据库、容器）或模糊名称过滤目录后再排序；中文别名词典位于 `aliases.json`，代码内保留兜底词典
- `cardPath` — 自定义 SVG 卡片输出路径（自动创建父目录）
- `explain` — 输出每条推荐的命中标签、依赖、文件信号与评分拆解
- `format` — `markdown`、`json` 或 `text`；`json` 返回结构化报告，含 `version`、`query`、`stack`、`scanRoot`、`projectDir`、`evidence`、`excluded` 统计、`groups`（monorepo 成员分组）、`resources`（非插件相关项目）、`installCommands`、`cardPath` 与逐条 `scoreBreakdown`

命令形式支持参数：`/radar --lang zh --compact --no-card --explain --format json --search docker --card-path /tmp/card.svg --include-installed`，也可以跟一个绝对工作区路径。命令默认输出易读的纯文本列表，需要表格时用 `--format markdown`，需要结构化数据时用 `--format json`；`--format ui` 保留为兼容的单行 JSON 输出，可视化面板不再使用命令通道。

返回内容包括：

- 识别出的技术栈；
- 推荐插件及中英文理由；
- 一张 SVG 分享卡片，路径为 `~/Downloads/dsh-radar/radar-card-<时间戳>.svg`。

卡片包含技术栈、推荐清单和仓库地址，可以直接发到社区（带上 `#DSHRadar`），顺手点个 Star 就是最好的支持。

## 识别依据

依赖从 `package.json`（含 monorepo 的 `apps/*` 与 `packages/*`）、`requirements.txt` / `pyproject.toml`（PEP 621 与 Poetry）/ `Pipfile` / `setup.py`、`go.mod` 和 `Cargo.toml`（含 `[dependencies.<name>]` 表）逐文件独立提取真实依赖名，映射为 20+ 个细粒度技术栈标签，如 `react`、`docker`、`kubernetes`、`database`、`docs`、`test`、`browser`、`security`、`terminal`；最多展示 12 个识别到的依赖名，方便核对雷达到底读了什么；同时识别锁文件、`tsconfig.json`、Python / Go / Rust / Java 项目文件、Docker / Kubernetes / SQL / MkDocs 配置、`.git`、`tests` 与 `docs` 目录，以及 `AGENTS.md`、`CLAUDE.md`、`README.md` 的开头部分。

如果工作区根目录没有项目信号，雷达会按清单权重向下搜索至多两层子目录中的项目清单，并在结果里标明 `项目目录`。识别到 monorepo（pnpm/npm workspaces 或 Lerna/Nx/Turbo/Rush）时，读取各成员的依赖并按成员项目分组推荐，命令与面板都会显示 `项目: <成员目录>` 分组标题。每个信号按强度加权（`dep` 3、`file`/`dir` 2、`ext`/`os` 1、`doc` 0.5），只有强信号（依赖、文件、目录或后缀）才能让插件进入 tier 1，因此 README 里随口提到某个框架不会劫持排名。最终排序综合标签匹配度、证据强度、stars、核验状态与风险，并限制每个分类最多 2 条，避免单一分类霸榜；同类别或同仓库 owner 的条目会被降权，以保证推荐多样性；符号链接文件不会被读取。所有读取都有字节上限，且只发生在本地。

SVG 卡片包含 `<title>` 和 `<desc>`，便于读屏软件识别。如果 Downloads 目录不可写，工具会返回推荐结果而不生成卡片，不会整体失败。

## 推荐目录

推荐来自 [`catalog.json`](catalog.json)。每条记录都经过人工整理，标注来源、分类、技术栈、风险级别和安装命令，并带 `kind: "plugin" | "app" | "list"`：仅 `plugin` 参与插件排名与安装命令；`app` / `list` 作为「相关项目」单独展示（最多 6 条，按技术栈匹配与 stars 排序），不会生成 `dsh plugin add` 命令。

- 来源分为“GitHub API 已核验”和“dsh.so 收录”，已核验条目带 `verifiedAt`（最近一次 API 核验日期），后者评分更低；可运行 `node scripts/verify-catalog.mjs --online` 检查 stars 偏差、仓库归档与时效；
- 已安装的插件默认自动跳过，可用 `includeInstalled` 显式包含；检测会跟随当前活动 profile（`DSH_PROFILE_DIR` 或 `~/.dsh/active-profile.json` / `profile.json`，兜底扫描 `~/.dsh/profiles/*`），解析符号链接与 Windows junction，并读取 `cordis.patch.yml`、`*.cordis.patch.json`、`package.json` 的 dependencies / `dsh.profile.bundles` 以及 `node_modules`（含作用域包）；
- 目录不含需要读取密钥却没有明确用途的插件；
- 评分是确定性的，不调用模型，也不依赖外部市场接口；
- CI 在每次推送时于 Linux 与 Windows（Node 22 / 24）检查语法、回归测试与目录完整性，并每周用 GitHub API 复核 stars、归档状态与 `verifiedAt` 时效（支持 `--format json` 与 `--update`）。

## 贡献插件

欢迎向 `catalog.json` 提交 PR。请提供：id、名称、仓库地址、`kind`（`plugin` / `app` / `list`）、技术栈标签、分类、一句推荐理由、来源标签、大致 stars、安装命令和风险说明。`plugin` 的安装命令需以 `dsh plugin add` 或「在 DSH 插件面板搜索」开头；`app` / `list` 不得使用 `dsh plugin add`。

## 项目状态

当前版本为 0.5.0：78 条目录（73 条 GitHub API 已核验）、加权信号识别、强证据门槛、分类上限、可解释评分、JSON 输出、嵌套项目与 monorepo 成员分组、composer dock 可视化面板（独立 Host 路由，不污染聊天）与 CI 校验。

仓库地址：https://github.com/hdxz-nb/dsh-radar

MIT License。
