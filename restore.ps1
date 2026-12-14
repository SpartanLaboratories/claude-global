# Restores this configuration on a new machine: makes ~/.claude read this checkout.
#
#   powershell -ExecutionPolicy Bypass -File restore.ps1          check, then restore
#   powershell -ExecutionPolicy Bypass -File restore.ps1 -Check   check only, change nothing
#
# Install the vercel-connect skill with its installer first. The script checks everything before
# it changes anything, and stops, changing nothing, when:
#   - the installed skill's folder (~/.agents/skills/vercel-connect) is missing;
#   - the checkout's skills\vercel-connect is a junction to any other folder;
#   - a folder of the checkout it links to, or a file it copies, is missing;
#   - something already stands at a path it would write in ~/.claude, other than the same junction
#     or a file with the same content: move it aside and run the script again.
# Otherwise it makes the checkout's skills\vercel-connect a junction to the installed skill (a
# clone writes it as a plain folder, whose files git keeps), makes a junction in ~/.claude for each
# linked folder, and copies the single files into ~/.claude. It runs no git command.
param(
  [switch]$Check,
  [string]$Claude = "$env:USERPROFILE\.claude",
  [string]$VercelTarget = "$env:USERPROFILE\.agents\skills\vercel-connect"
)
$ErrorActionPreference = 'Stop'
$Checkout = $PSScriptRoot

# The folders ~/.claude reads through a junction, and the files that stay real there: the README's
# table marks each.
$Folders = 'agents', 'skills', 'hooks', 'shared', 'general', 'nomenclature', 'tools',
  'admin-team\desk', 'admin-team\archivist', 'admin-team\confidence', 'admin-team\graphify'
$Files = 'CLAUDE.md', 'settings.json', 'rule-index.md', 'admin-team\settings.json',
  'admin-team\launch.cmd', 'admin-team\predicted-issues.md', 'admin-team\rule-files.json',
  'admin-team\export-questions.js', 'admin-team\agenda.js', 'admin-team\repeats.js',
  'admin-team\test\agenda.test.js', 'admin-team\test\repeats.test.js'

function Say($t) { Write-Output $t }
function IsLink($p) { $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue; [bool]($i -and ($i.Attributes -band [IO.FileAttributes]::ReparsePoint)) }
function LinkTarget($p) { ([string](@((Get-Item -LiteralPath $p -Force).Target)[0])).TrimEnd('\') -replace '^\\\\\?\\', '' }
function Same($a, $b) { [IO.Path]::GetFullPath($a).TrimEnd('\') -eq [IO.Path]::GetFullPath($b).TrimEnd('\') }
function SameContent($a, $b) { (Get-FileHash -LiteralPath $a).Hash -eq (Get-FileHash -LiteralPath $b).Hash }

# Every check, before anything changes; each problem is one line.
$bad = New-Object Collections.Generic.List[string]
$vercel = Join-Path $Checkout 'skills\vercel-connect'
$vercelPlain = $false
if (-not (Test-Path -LiteralPath $VercelTarget -PathType Container)) {
  $bad.Add("install the vercel-connect skill first: $VercelTarget is missing")
} elseif (IsLink $vercel) {
  if (-not (Same (LinkTarget $vercel) $VercelTarget)) { $bad.Add("the checkout's skills\vercel-connect is a junction to another folder: $(LinkTarget $vercel)") }
} elseif (Test-Path -LiteralPath $vercel) {
  $vercelPlain = $true
}

$links = New-Object Collections.Generic.List[string]
foreach ($f in $Folders) {
  $source = Join-Path $Checkout $f
  $target = Join-Path $Claude $f
  if (-not (Test-Path -LiteralPath $source -PathType Container)) { $bad.Add("missing in the checkout: $f"); continue }
  if (IsLink $target) {
    if (-not (Same (LinkTarget $target) $source)) { $bad.Add("already stands, a link to another folder: $target") }
    continue
  }
  if (Test-Path -LiteralPath $target) { $bad.Add("already stands: $target"); continue }
  $links.Add($f)
}

$copies = New-Object Collections.Generic.List[string]
foreach ($f in $Files) {
  $source = Join-Path $Checkout $f
  $target = Join-Path $Claude $f
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { $bad.Add("missing in the checkout: $f"); continue }
  if (Test-Path -LiteralPath $target) {
    if (-not (Test-Path -LiteralPath $target -PathType Leaf) -or -not (SameContent $source $target)) { $bad.Add("already stands: $target") }
    continue
  }
  $copies.Add($f)
}

if ($bad.Count) { $bad | ForEach-Object { Say $_ }; Say "STOPPED: $($bad.Count) problem(s), nothing changed"; exit 2 }
if ($Check) { Say "CHECKED: $($links.Count) junction(s) and $($copies.Count) file(s) to make$(if ($vercelPlain) { ', and skills\vercel-connect to link' }); nothing changed"; exit 0 }

# The changes; on a failure, the junctions and files this run made are removed again.
$made = New-Object Collections.Generic.List[string]
try {
  if ($vercelPlain) {
    Remove-Item -LiteralPath $vercel -Recurse -Force
    New-Item -ItemType Junction -Path $vercel -Target $VercelTarget | Out-Null
    Say 'linked skills\vercel-connect to the installed skill'
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $Claude 'admin-team') | Out-Null
  foreach ($f in $links) {
    $target = Join-Path $Claude $f
    New-Item -ItemType Junction -Path $target -Target (Join-Path $Checkout $f) | Out-Null
    $made.Add($target)
    Say "linked $f"
  }
  foreach ($f in $copies) {
    $target = Join-Path $Claude $f
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    Copy-Item -LiteralPath (Join-Path $Checkout $f) -Destination $target
    $made.Add($target)
    Say "copied $f"
  }
} catch {
  Say "FAILED: $($_.Exception.Message)"
  for ($i = $made.Count - 1; $i -ge 0; $i--) {
    $p = $made[$i]
    if (IsLink $p) { [IO.Directory]::Delete($p, $false) } else { Remove-Item -LiteralPath $p -Force }
  }
  Say 'STOPPED: what this run made in ~/.claude is removed'
  exit 1
}
Say 'DONE'
