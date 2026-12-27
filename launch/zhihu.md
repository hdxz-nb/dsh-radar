问：DeepSeek Harness 插件这么多，怎么选？

可以试试我做的 dsh-radar。它不做又一个市场，而是从「你现在这个项目是什么栈」出发：只读解析 package.json、requirements.txt / pyproject.toml / Pipfile / setup.py、go.mod、Cargo.toml 里的真实依赖名，结合锁文件、AGENTS.md、常见源码后缀，给出 5 个经过核验的 DSH 插件，每个附一句理由，并生成一张可分享的 SVG 卡片。报告里会列出识别到的依赖名，方便核对。

![雷达卡片示例](https://raw.githubusercontent.com/hdxz-nb/dsh-radar/main/docs/preview.svg)

三个设计取舍：
1. 不联网、不遥测、不读密钥、不自动安装——推荐归推荐，装不装由人决定。
2. 人工整理的 78 条目录（73 条经 GitHub API 核验），每条标注来源是 GitHub API 已核验还是 dsh.so 仅收录，后者评分更低；同类插件最多占 2 个名额，不让高星通用插件刷屏。
3. 已安装插件会自动去重，栈优先的确定性打分，不调模型。

仓库：https://github.com/hdxz-nb/dsh-radar
安装：`dsh plugin add github:hdxz-nb/dsh-radar`；用法：会话里输入 `/radar`，或让智能体调用 `radar_recommend`。

如果觉得有用，欢迎给仓库点个 ⭐ Star，也欢迎提 PR 补充你认可的插件。
