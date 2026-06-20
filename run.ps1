# run.ps1 — one full cycle of the SACH reels pipeline.
# Phase A (default): ingest -> build -> render. Reels land in out/ for review.
# Phase B: add -Post to also publish (only acts if LIVE=true in .env).
param([switch]$Post)

$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

Write-Host "`n=== [1/3] INGEST ===" -ForegroundColor Cyan
node ingest.mjs

Write-Host "`n=== [2/3] BUILD (transcribe + gate + select + cut) ===" -ForegroundColor Cyan
node build.mjs

Write-Host "`n=== [3/3] RENDER ===" -ForegroundColor Cyan
node render.mjs

if ($Post) {
  Write-Host "`n=== [4] POST ===" -ForegroundColor Cyan
  node post.mjs --go
} else {
  Write-Host "`nPhase A complete. Review reels in out\. Run with -Post (and LIVE=true) to publish." -ForegroundColor Green
}
