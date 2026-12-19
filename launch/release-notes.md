# v0.1.0 Release Notes

- 扫描当前工作区技术栈：package.json、锁文件、tsconfig、Python/Go/Rust/Java 清单、Docker/CI 配置、常见源码后缀，以及 AGENTS.md / CLAUDE.md / README.md 开头部分；读取均有字节上限，且只发生在本地。
- 从人工整理、标注来源的目录推荐 5 个 DSH 插件；已安装插件自动去重；GitHub 已核验与 dsh.so 收录来源分开计分。
- 支持 `/radar` 命令与 `radar_recommend` 工具，参数：`limit`、`language`、`compact`、`card`、`includeExperimental`。
- 生成可分享 SVG 卡片（含 `<title>` 与 `<desc>`），写入 `~/Downloads/dsh-radar/`；目录不可写时只返回推荐结果。
- 无网络请求、无遥测、不读密钥、不自动安装；兼容 DSH `^0.3.0-rc.3`。

安装：`dsh plugin add github:hdxz-nb/dsh-radar`
