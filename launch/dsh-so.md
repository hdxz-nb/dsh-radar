# dsh-radar

扫描当前项目的技术栈，从收录的 DSH 插件中挑出 5 个，并生成一张可分享的 SVG 卡片。

使用方式：在会话里输入 `/radar`，或让智能体调用 `radar_recommend`。

实现说明：
- 读取 `package.json`、Python 依赖文件、`go.mod`、`Cargo.toml`、锁文件、`AGENTS.md`、`README.md` 及常见源码后缀识别技术栈，单次读取有字节上限
- 目录收录 78 条（73 条经 GitHub API 核验），每条标注来源：GitHub 仓库已核验，或 dsh.so 收录
- 已安装的插件在推荐时自动跳过
- 分享卡写入 `~/Downloads/dsh-radar/`

插件不发起网络请求，不读取密钥，不自动安装任何东西。兼容 DSH `^0.3.0-rc.3`。

仓库：https://github.com/hdxz-nb/dsh-radar
