#requires -Version 7
<#
.SYNOPSIS
  列出這個帳號現在能用的 Codex 與 Antigravity 模型，給主持人在開會前挑最強的那一個。
  只列出，不替你選：哪個最強要看說明文字，模型名稱和排序會變。
#>
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

'== Codex（codex debug models；依官方排序，說明是官方原文）=='
try {
    $catalog = codex debug models 2>$null | Out-String | ConvertFrom-Json
    $catalog.models | Where-Object visibility -eq 'list' | Sort-Object priority | ForEach-Object {
        '{0}  |  {1}  |  思考強度：{2}' -f $_.slug, $_.description, ($_.supported_reasoning_levels.effort -join '/')
    }
} catch {
    "讀不到 Codex 的模型清單：$($_.Exception.Message)"
}

''
'== Antigravity（agy models；依官方排序，名稱括號內是思考強度）=='
try {
    agy models 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -match "`t" } | ForEach-Object { $_ -replace "`t", '  |  ' }
} catch {
    "讀不到 Antigravity 的模型清單：$($_.Exception.Message)"
}
