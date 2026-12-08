#requires -Version 7
<#
.SYNOPSIS
  把同一份提問單同時交給 Codex 與 Antigravity（agy），各自獨立作答，回覆存成檔案。

.DESCRIPTION
  兩邊同時執行、互相看不到：回覆先寫在工作區以外的暫存資料夾，
  全部結束後才一起搬進 -OutDir，所以作答途中誰也讀不到別人的答案。
  兩邊都只有唯讀權限（Codex 用唯讀沙箱，agy 用 plan 模式且不能執行指令）。

.EXAMPLE
  & ask.ps1 -Root D:\repo -Brief D:\repo\docs\meeting\20261127-x\1_根因_brief.md `
            -OutDir D:\repo\docs\meeting\20261127-x\原始回覆 -Tag 1

  產生 原始回覆\1_codex.md 與 原始回覆\1_antigravity.md。
  每一方印一行：OK、FAILED，或 QUOTA（紀錄看起來是額度不足），後面附用的模型。
  結束代碼：0 全部成功；1 至少一方失敗（成功的一方仍會存檔）；2 參數錯誤。
#>
param(
    # 工作區根目錄。提問單、提問單列出的檔案、回覆資料夾都必須在它底下（agy 讀不到工作區外的檔案）。
    [Parameter(Mandatory)][string]$Root,
    # 提問單（brief）的路徑。
    [Parameter(Mandatory)][string]$Brief,
    # 回覆要存到哪個資料夾。
    [Parameter(Mandatory)][string]$OutDir,
    # 檔名前綴，通常是輪次：1、2、3。
    [Parameter(Mandatory)][string]$Tag,
    # 要問誰。
    [ValidateSet('codex', 'antigravity')][string[]]$Who = @('codex', 'antigravity'),
    # 模型。主持人每場會議前用 models.ps1 查出當時最強的模型，明確傳進來；
    # 下面的預設值只是 2026-11-27 當天查到的最強模型，會過時。給空字串就用各 CLI 自己設定的預設模型。
    [string]$CodexModel = 'gpt-6.2-astra',
    # 第一輪用 xhigh；第二、三輪由主持人傳 high（見 SKILL.md「各輪的思考強度」）。
    [string]$CodexEffort = 'xhigh',
    [string]$AgyModel = 'gemini-4-neon-xhigh',
    # 每一方最多等幾分鐘。
    [int]$TimeoutMin = 30
)

$ErrorActionPreference = 'Stop'

function Test-Under([string]$Path, [string]$Base) {
    $b = $Base.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
    return ($Path + [IO.Path]::DirectorySeparatorChar).StartsWith($b, [StringComparison]::OrdinalIgnoreCase)
}

try {
    $Root = (Resolve-Path -LiteralPath $Root).Path
    $Brief = (Resolve-Path -LiteralPath $Brief).Path
    New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
    $OutDir = (Resolve-Path -LiteralPath $OutDir).Path
    if (-not (Test-Under $Brief $Root)) { throw "提問單不在工作區底下：$Brief" }
    if (-not (Test-Under $OutDir $Root)) { throw "回覆資料夾不在工作區底下：$OutDir（下一輪要讓各方讀得到）" }
} catch {
    Write-Output "BAD_ARGS: $($_.Exception.Message)"
    exit 2
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ('ai-meeting-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null

$base = "請讀取檔案 $Brief ，完全依照其中的指示作答；提問單若有「角色」一節，依其中指派給你的角色作答。只讀該檔列出的檔案，不要修改或建立任何檔案。直接輸出完整回覆，不要加開場白或結語。"
# 各方要知道自己是誰，才對得上提問單裡的角色指派。
$codexPrompt = '你是這場會議的與會者 Codex。' + $base
# agy 在非互動模式下一想執行 shell 指令就會被拒絕、整輪沒有輸出，所以要明講只用讀檔工具。
$agyPrompt = '你是這場會議的與會者 Antigravity。' + $base + '只用讀檔工具，不要執行任何 shell 指令，不要列目錄。'

$jobs = [ordered]@{}

if ($Who -contains 'codex') {
    if (Get-Command codex -ErrorAction SilentlyContinue) {
        $jobs.codex = Start-Job -ArgumentList $Root, $codexPrompt, (Join-Path $tmp 'codex.md'), (Join-Path $tmp 'codex.log'), $CodexModel, $CodexEffort -ScriptBlock {
            param($root, $prompt, $out, $log, $model, $effort)
            [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
            $a = @('exec', '-s', 'read-only', '--ephemeral', '--skip-git-repo-check', '--color', 'never', '-C', $root, '-o', $out)
            if ($model) { $a += @('-m', $model) }
            if ($effort) { $a += @('-c', "model_reasoning_effort=$effort") }
            codex @a $prompt *> $log
        }
    } else {
        Write-Output 'codex: FAILED 找不到 codex 指令'
    }
}

if ($Who -contains 'antigravity') {
    if (Get-Command agy -ErrorAction SilentlyContinue) {
        $jobs.antigravity = Start-Job -ArgumentList $Root, $agyPrompt, (Join-Path $tmp 'antigravity.md'), (Join-Path $tmp 'antigravity.log'), $AgyModel, ($TimeoutMin * 60 - 30) -ScriptBlock {
            param($root, $prompt, $out, $log, $model, $seconds)
            [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
            # agy 以執行當下的目錄為工作區；不在根目錄執行，工作區外的檔案會被自動拒絕。
            Set-Location -LiteralPath $root
            $a = @('-p', $prompt, '--mode', 'plan', '--add-dir', ($root -replace '\\', '/'), '--print-timeout', "${seconds}s")
            if ($model) { $a += @('--model', $model) }
            agy @a > $out 2> $log
        }
    } else {
        Write-Output 'antigravity: FAILED 找不到 agy 指令'
    }
}

if ($jobs.Count -gt 0) {
    Wait-Job -Job @($jobs.Values) -Timeout ($TimeoutMin * 60) | Out-Null
}

$failed = $Who.Count - $jobs.Count
foreach ($name in $jobs.Keys) {
    $job = $jobs[$name]
    $src = Join-Path $tmp "$name.md"
    $log = Join-Path $tmp "$name.log"
    $reason = $null

    if ($job.State -eq 'Running') {
        Stop-Job -Job $job
        $reason = "超過 $TimeoutMin 分鐘沒有完成"
    } elseif (-not (Test-Path -LiteralPath $src) -or (Get-Item -LiteralPath $src).Length -eq 0) {
        $reason = '沒有產生回覆'
    } else {
        $text = Get-Content -LiteralPath $src -Raw -Encoding utf8
        if ($text -match 'no output produced' -and $text.Length -lt 200) { $reason = '沒有產生回覆（多半是想執行指令或讀工作區外的檔案被拒絕）' }
    }

    $model = if ($name -eq 'codex') { "$CodexModel（$CodexEffort）" } else { $AgyModel }

    if ($reason) {
        $failed++
        # 額度不足和其他失敗要分開：只有額度不足才降級模型。
        $all = (@($src, $log) | Where-Object { Test-Path -LiteralPath $_ } | ForEach-Object { Get-Content -LiteralPath $_ -Raw -Encoding utf8 }) -join "`n"
        $kind = if ($all -match '(?i)quota|rate.?limit|usage limit|exhausted|\b429\b|prepaid balance|spend.?cap|out of credits|insufficient') { 'QUOTA' } else { 'FAILED' }
        Write-Output "${name}: $kind $reason｜模型 $model"
        foreach ($f in @($src, $log)) {
            if ((Test-Path -LiteralPath $f) -and (Get-Item -LiteralPath $f).Length -gt 0) {
                Write-Output "  --- $f 的最後幾行 ---"
                Get-Content -LiteralPath $f -Tail 15 -Encoding utf8 | ForEach-Object { "  $_" }
            }
        }
    } else {
        $dest = Join-Path $OutDir "${Tag}_$name.md"
        Set-Content -LiteralPath $dest -Value $text.Trim() -Encoding utf8
        Write-Output "${name}: OK $dest（$($text.Trim().Length) 字元）｜模型 $model"
    }
    Remove-Job -Job $job -Force
}

if ($failed -gt 0) {
    Write-Output "紀錄檔保留在 $tmp"
    exit 1
}
Remove-Item -LiteralPath $tmp -Recurse -Force
exit 0
