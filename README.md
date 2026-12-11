# mako-skills

我在 Claude Code 使用的 skill。這個 repo 就是 `~/.claude/skills` 本身，改完直接 commit，不另外複製資料夾備份。

## Skill 清單與來源

| Skill | 用途 | 來源 |
| --- | --- | --- |
| [grill-me](grill-me/SKILL.md) | 逐題追問，把計畫或設計問清楚 | 改自 mattpocock/skills 的 [grill-me](https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/skills/productivity/grill-me/SKILL.md)（現行版的內容在 [grilling](https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/skills/productivity/grilling/SKILL.md)） |
| [to-prd](to-prd/SKILL.md) | 把需求整理成 PRD | 改自 mattpocock/skills 的 [to-prd](https://github.com/mattpocock/skills/blob/3832253f149ea165f45a32ea727886e6d0094d60/skills/engineering/to-prd/SKILL.md)（舊版；現在改名為 [to-spec](https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/skills/engineering/to-spec/SKILL.md)） |
| [diagnosing-bugs](diagnosing-bugs/SKILL.md) | 先找出原因再修 bug | 改自 mattpocock/skills 的 [diagnosing-bugs](https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/skills/engineering/diagnosing-bugs/SKILL.md)，並參考 obra/superpowers 的 [systematic-debugging](https://github.com/obra/superpowers/blob/main/skills/systematic-debugging/SKILL.md) |
| [retro](retro/SKILL.md) | 回顧開發過程，提出環境改善 | 參考 mattpocock/skills 的 [retro](https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/skills/engineering/retro/SKILL.md) 重寫 |
| [phase-dev-spec-planner](phase-dev-spec-planner/SKILL.md) | 把一個 phase 寫成規格並拆階段 | 自製；少部分規則參考 obra/superpowers 的 [writing-plans](https://github.com/obra/superpowers/blob/main/skills/writing-plans/SKILL.md) 與 [mattpocock/skills](https://github.com/mattpocock/skills)（模組與測試範圍來自 to-prd） |
| [phase-dev-runner](phase-dev-runner/SKILL.md) | 執行計畫中的一個階段 | 自製 |
| [phased-automation-runner](phased-automation-runner/SKILL.md) | 自動跑完整份階段計畫 | 自製 |
| [state-modeling](state-modeling/SKILL.md) | 設計業務物件的狀態機 | 自製 |
| [database-modeling](database-modeling/SKILL.md) | 資料庫與資料模型設計 | 自製 |
| [ai-meeting](ai-meeting/SKILL.md) | 讓 Claude、Codex、Antigravity 一起討論 | 自製 |
| [spec-diagrams](spec-diagrams/SKILL.md) | 用資料畫泳道圖、網站架構圖、頁面流程圖與切版 wireframe | 自製；輸出用 [draw.io](https://www.drawio.com/) 的檔案格式，可以用 draw.io 開啟繼續改 |

標「自製」的開發流程 skill，在 2026-12 整理時比較過 [mattpocock/skills](https://github.com/mattpocock/skills) 和 [obra/superpowers](https://github.com/obra/superpowers) 的做法。兩者都是 MIT 授權，授權全文在 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。

## 需要的環境

| 工具 | 用在哪裡 | 沒有的話 |
| --- | --- | --- |
| Claude Code、git、Node.js（目前用 24）、bash | 全部的流程與腳本 | 開發流程 skill 不能用 |
| Codex CLI（目前用 0.173.0），先執行 `codex login` | 審查計畫、獨立驗證、ai-meeting | 驗證改由 Antigravity，再不行由另一個 Claude 模型做 |
| Antigravity CLI `agy`（目前用 1.5.25），要先登入 | 寫程式、備援驗證、ai-meeting | 程式改由 Claude 寫 |
| Python 3、Chrome 或 Edge | spec-diagrams 的腳本與預覽截圖 | 沒有瀏覽器時只能產生 SVG，不能截圖檢查 |
| PowerShell 7（`pwsh`） | ai-meeting 的腳本；專案自己的 `.ps1` 腳本 | ai-meeting 不能問 Codex 和 Antigravity |

Codex 和 Antigravity 都不能用時（例如額度用完），在 Stage Plan 寫 `Reviewer: claude` 和 `Code writer: claude`：計畫審查、diff 審查和每個階段的獨立驗證，都直接交給另一個 Claude 模型，不再先試 Codex 和 Antigravity；程式由 Claude 寫。

## 安裝到另一台電腦（macOS、Linux、Windows 都一樣）

`~/.claude/skills` 可能已經存在（裡面有 app 同步的 `synced/`），所以在原資料夾接上 repo，不用 `git clone`。Windows 請在 Git Bash 執行。

```sh
mkdir -p ~/.claude/skills && cd ~/.claude/skills
git init -b main
git remote add origin git@github.com:mary510513/mako-skills.git
git pull origin main
git branch -u origin/main
```

如果 `git pull` 說有檔案會被覆蓋，代表那台電腦已有同名的 skill：先把它移到別處再重跑，不要強制覆蓋。

裝完後確認工具都在：

```sh
node -v; codex login status; node ~/.claude/skills/phase-dev-runner/scripts/agy-run.mjs check; pwsh -v
```

- 開工前先 `git pull`，改完 skill 就 commit 並 push，兩台電腦才會一致。
- Mac 跑長時間的流程時要避免睡眠，例如另開終端機執行 `caffeinate -i`。
- 登入狀態、`~/.claude/settings.json`、`~/.claude/CLAUDE.md` 和 hook 不在這個 repo，每台電腦要各自設定。

`synced/` 是 Claude app 自動同步的 Anthropic skill，不放進這個 repo。
