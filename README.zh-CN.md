# dsh-radar · 插件雷达

> 按项目技术栈推荐 DSH 插件，本地生成分享卡片。

DeepSeek Harness 的插件数量已经很多。真正的问题不是“有没有”，而是“现在这个项目该装哪一个”。`dsh-radar` 在会话里读一下当前工作区的特征，然后从人工整理的目录里挑出 5 个插件，附上理由，并生成一张可分享的 SVG 卡片。

插件只在本地运行：不联网、不上传数据、不读取密钥、不自动安装任何东西。

## 安装

兼容 DSH `^0.3.0-rc.3`。

```bash
dsh plugin add github:hdxz-nb/dsh-radar
```

也可以下载 release 压缩包后执行 `dsh plugin add ./dsh-radar-0.1.0.tgz`。该 bundle 没有构建脚本，不需要配置 `allowBuilds`。

## 使用

在任意会话中输入 `/radar`，或让智能体调用 `radar_recommend`（可选参数：`limit` 1–10、`includeExperimental`）。

返回内容包括：

- 识别出的技术栈；
- 5 个推荐插件及推荐理由；
- 一张 SVG 分享卡片，路径为 `~/Downloads/dsh-radar/radar-card-<时间戳>.svg`。

卡片包含技术栈、推荐清单和仓库地址，可以直接发到社区。

## 识别依据

读取范围包括 `package.json`、锁文件、`tsconfig.json`、Python / Go / Rust / Java 项目文件、Docker 与 CI 配置、常见源码后缀，以及 `AGENTS.md`、`CLAUDE.md`、`README.md` 的开头部分。所有读取都有字节上限，且只发生在本地。

## 推荐目录

推荐来自 [`catalog.json`](catalog.json)。每条记录都经过人工整理，标注来源、分类、技术栈、风险级别和安装命令。

- 来源分为“GitHub API 已核验”和“dsh.so 收录”，后者评分更低；
- 已安装的插件会自动跳过；
- 目录不含需要读取密钥却没有明确用途的插件；
- 评分是确定性的，不调用模型，也不依赖外部市场接口。

## 贡献插件

欢迎向 `catalog.json` 提交 PR。请提供：id、名称、仓库地址、技术栈标签、分类、一句推荐理由、来源标签、大致 stars、安装命令和风险说明。

## 项目状态

当前版本为 0.1.0，已通过本地测试：技术栈识别、推荐数量、卡片生成、已安装插件去重。

仓库地址：https://github.com/hdxz-nb/dsh-radar

MIT License。# dsh-radar · 插件雷达

**几万个 DSH 插件里，按你的项目告诉你现在该装哪 5 个。**

`dsh-radar` 扫描当前工作区的技术栈，推荐经过核验的 DeepSeek Harness 插件，每个都附一句推荐理由，并生成一张可分享的 SVG 卡片。它不自动安装任何东西，也不联网上传数据。

## 安装

需要 DSH `^0.3.0-rc.3`。

```bash
dsh plugin add github:hdxz-nb/dsh-radar
```

也可以下载 release 压缩包后用 `dsh plugin add ./dsh-radar-0.1.0.tgz` 安装。本插件没有构建脚本，不需要 `allowBuilds`。

## 使用

在任意会话中输入：

```text
/radar
```

或者让智能体调用 `radar_recommend`（可选参数 `limit` 1–10、`includeExperimental`）。两种方式都会返回 Markdown 表格，并把分享卡写到：

```text
~/Downloads/dsh-radar/radar-card-<时间戳>.svg
```

卡片包含识别出的技术栈、5 个推荐及理由、本仓库地址。发图时带上 `#DSHRadar` 就行——传播回路就是这么简单。

## 识别依据

`package.json`、锁文件、`tsconfig.json`、Python/Go/Rust/Java 清单、Docker 与 CI 文件、常见源码后缀，以及 `AGENTS.md`、`CLAUDE.md`、`README.md` 的前若干字节。全部是本地有界读取。

## 目录收录原则

- [`catalog.json`](catalog.json) 每条都人工整理：来源 URL、分类、技术栈标签、风险说明。
- `source` 字段区分「GitHub API 已核验」和「dsh.so 仅收录」；后者评分更低。
- 已安装插件会在本地读取 profile patch 后去重。
- 不联网、不遥测、不读密钥、不自动安装。安装插件前请自己看一眼源码。

## 贡献插件

向 `catalog.json` 提 PR，包含：id、名称、仓库地址、技术栈标签、分类、一句推荐理由、来源标签、大致 stars、安装命令、风险说明。不要收录「读取密钥但没有明确必要理由」的插件。

## 为什么做它

DSH 生态真正的瓶颈是发现：dsh.so 收录几万个插件，awesome 列表几万星，但绝大多数新插件根本没人看到。Radar 是一个很小、确定性、按项目出发的答案——不调模型、不做排名服务、不依赖市场 API。

MIT 协议。
