$dest = "C:\Users\richt\Documents\Coding\Archive\merger_arb_dashboard\merger-arb-dashboard-migration"
$src = Split-Path -Parent $MyInvocation.MyCommand.Path

Get-ChildItem -Path "$src\frontend","$src\backend" -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length)
    $target = Join-Path $dest $rel
    $dir = Split-Path -Parent $target
    if (!(Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    Copy-Item $_.FullName $target -Force
    Write-Host "  Updated: $rel"
}

Write-Host "`nDone — restart backend (uvicorn) for spread_calc changes." -ForegroundColor Green
