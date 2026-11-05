# Daily story reel: render from live SACH data and post (Task Scheduler).
Set-Location -Path "D:\sach-reels"
$log = "D:\sach-reels\story-reel.log"
"`n=== $(Get-Date -Format 'yyyy-MM-dd HH:mm') ===" | Out-File -FilePath $log -Append -Encoding utf8
node story-reel.mjs --go *>&1 | Where-Object { $_ -notmatch '^\s*rendering' } | Out-File -FilePath $log -Append -Encoding utf8
