标题：做了一个 DSH 插件雷达：读依赖文件，按技术栈推荐 5 个插件

正文：
DSH 的插件太多了（dsh.so 收录 37,000+），awesome 列表几万星，但真到自己项目里，还是不知道该装哪个。

我做了个小插件 dsh-radar：在会话里输入 /radar，它会从 package.json、requirements.txt / pyproject.toml / Pipfile / setup.py、go.mod、Cargo.toml 中提取真实依赖名，再结合锁文件、AGENTS.md 和源码后缀识别技术栈，推荐 5 个经过核验的 DSH 插件，每个附一句理由，并生成一张可分享的 SVG 卡片。报告里还会列出识别到的依赖名，方便核对它到底读了什么。

![雷达卡片示例](https://raw.githubusercontent.com/hdxz-nb/dsh-radar/main/docs/preview.svg)

几个刻意的设计：
- 不联网、不遥测、不读密钥、不自动安装；
- 人工整理的 58 条目录（默认池 42 条已核验低风险），来源和 stars 都标注，GitHub API 已核验的和 dsh.so 仅收录的分开展示；
- 同类插件最多占 2 个名额，已装插件自动去重；
- 栈优先的确定性打分，不调模型。

仓库： https://github.com/hdxz-nb/dsh-radar
安装： dsh plugin add github:hdxz-nb/dsh-radar

如果觉得有用，麻烦给仓库点个 ⭐ Star，也欢迎提 PR 补充你认可的插件、晒出你的雷达卡片（#DSHRadar）。
