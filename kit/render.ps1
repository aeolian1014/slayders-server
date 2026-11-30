param([string]$Deck, [string]$Out)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force $Out | Out-Null
Get-ChildItem $Out -Filter *.png | Remove-Item
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open((Resolve-Path $Deck).Path, $true, $false, $false)
foreach ($s in $p.Slides) { $s.Export((Join-Path (Resolve-Path $Out).Path ("s{0:D2}.png" -f $s.SlideIndex)), "PNG", 1600, 900) }
$p.Close()
if ($app.Presentations.Count -eq 0) { $app.Quit() }
"exported " + (Get-ChildItem $Out -Filter *.png).Count
