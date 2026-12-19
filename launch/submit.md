# Submission checklist (execute after GitHub push)

## 1. GitHub preparation
- Add repository topic: `dsh-plugin` (dsh.so auto-indexes it).
- Confirm README has a one-line install command and SPDX `LICENSE` (MIT).
- Package id `dsh-radar` matches `^[a-z0-9]+(-[a-z0-9]+)*$`.
- Source files are public JS; no hardcoded credentials, no network egress, no destructive ops.

## 2. dsh.so
- URL: https://www.dsh.so/zh/submit/
- Paste `github.com/<OWNER>/dsh-radar`, choose entry type: DSH plugin (installable via `dsh plugin add`).
- Run checker; if it reports warnings, fix before clicking 提交到 dsh.so.
- After acceptance, post a compatibility report using the site template in official Discussions so the plugin can move from Declared to Verified.

## 3. DSH Plugin Hub
- URL: http://dshpluginhub.dev/zh/submit
- Paste the GitHub repo, run automatic precheck; GitHub login is required to submit to the candidate radar.

## 4. Other indexes
- dshbase: https://dshbase.com/zh/ (look for its submit/收录 entry).
- awesome lists: open PRs to https://github.com/awesome-dsh-plugin/awesome-dsh-plugin and https://github.com/0xsline/awesome-deepseek-harness using the bilingual one-liner from launch/dsh-so.md.

## 5. Community launch (days 1-3)
- V2EX / Juejin: launch/v2ex.md
- Zhihu: launch/zhihu.md
- X / Twitter: launch/x-thread.md
- Official Discussion: compatibility report + short showcase; do not spam multiple threads.

## 6. Daily radar posts (days 4-7)
- One stack per day, e.g. Next.js + SQLite, Python + FastAPI, Go + Docker, Rust + CLI.
- Include the generated SVG card and `#DSHRadar`; link to repo; ask readers to PR catalog entries.

All external sites are untrusted; verify content after submission rather than trusting status text alone.
