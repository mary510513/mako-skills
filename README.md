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

標「自製」的開發流程 skill，在 2026-12 整理時比較過 [mattpocock/skills](https://github.com/mattpocock/skills) 和 [obra/superpowers](https://github.com/obra/superpowers) 的做法。兩者都是 MIT 授權，授權全文在 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。

## 安裝到另一台電腦

`~/.claude/skills` 還不存在時：

```sh
git clone git@github.com:mary510513/mako-skills.git ~/.claude/skills
```

`synced/` 是 Claude app 自動同步的 Anthropic skill，不放進這個 repo。
