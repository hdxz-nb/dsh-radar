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

也可以下载 release 压缩包后执行 `dsh plugin add ./dsh-radar-0.1.0.tgz`。该 bundle 没有构建脚本，不需要配置 `allowBuilds`。

## 使用

在任意会话中输入 `/radar`，或让智能体调用 `radar_recommend`。

可选参数：

- `limit` — 推荐数量，1–10（默认 5）
- `language` — `zh`、`en` 或 `auto`（默认按系统语言自动判断）
- `compact` — 用简短列表代替表格
- `card` — 设为 `false` 则不生成 SVG 卡片
- `includeExperimental` — 包含标记为实验性的插件
- `explain` — 输出每条推荐的命中标签、依赖、文件信号与分数
- `format` — `markdown`、`json` 或 `text`；`json` 返回结构化报告，含 `evidence`、`excluded` 统计、`installCommands` 与逐条匹配信号

命令形式支持参数：`/radar --lang zh --compact --no-card --explain --format json`，也可以跟一个绝对工作区路径。

返回内容包括：

- 识别出的技术栈；
- 推荐插件及中英文理由；
- 一张 SVG 分享卡片，路径为 `~/Downloads/dsh-radar/radar-card-<时间戳>.svg`。

卡片包含技术栈、推荐清单和仓库地址，可以直接发到社区（带上 `#DSHRadar`），顺手点个 Star 就是最好的支持。

## 识别依据

依赖从 `package.json`（JSON）、`requirements.txt` / `pyproject.toml`（PEP 621 与 Poetry）/ `Pipfile` / `setup.py`、`go.mod` 和 `Cargo.toml`（含 `[dependencies.<name>]` 表）中提取真实依赖名，映射为 `react`、`python-web`、`data`、`test`、`terminal` 等细粒度技术栈标签；最多展示 8 个识别到的依赖名，方便核对雷达到底读了什么；源码后缀会递归采样两层目录；同时识别锁文件、`tsconfig.json`、Python / Go / Rust / Java 项目文件、Docker 与 CI 配置，以及 `AGENTS.md`、`CLAUDE.md`、`README.md` 的开头部分。所有读取都有字节上限，且只发生在本地。

SVG 卡片包含 `<title>` 和 `<desc>`，便于读屏软件识别。如果 Downloads 目录不可写，工具会返回推荐结果而不生成卡片，不会整体失败。

## 推荐目录

推荐来自 [`catalog.json`](catalog.json)。每条记录都经过人工整理，标注来源、分类、技术栈、风险级别和安装命令。

- 来源分为“GitHub API 已核验”和“dsh.so 收录”，已核验条目带 `verifiedAt`（最近一次 API 核验日期），后者评分更低；可运行 `node scripts/verify-catalog.mjs --online` 检查 stars 偏差、仓库归档与时效；
- 已安装的插件会自动跳过；
- 目录不含需要读取密钥却没有明确用途的插件；
- 评分是确定性的，不调用模型，也不依赖外部市场接口。

## 贡献插件

欢迎向 `catalog.json` 提交 PR。请提供：id、名称、仓库地址、技术栈标签、分类、一句推荐理由、来源标签、大致 stars、安装命令和风险说明。

## 项目状态

当前版本为 0.1.0，已通过本地测试：技术栈识别、推荐数量、卡片生成、已安装插件去重。

仓库地址：https://github.com/hdxz-nb/dsh-radar

MIT License。
