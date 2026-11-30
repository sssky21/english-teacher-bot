# Windows 작업 스케줄러에 "영어수업 미리 만들기" 작업을 등록합니다.
#  - 로그인할 때 + 매일 12:30 에 실행 (그 시간에 PC가 꺼져 있었으면 켜졌을 때 실행)
#  - 7일치를 미리 만들어 두므로, 일주일에 한 번만 PC를 켜도 아침 7시 발송은 끊기지 않습니다.
# 실행: PowerShell 에서  powershell -ExecutionPolicy Bypass -File .\setup-scheduler.ps1

$bat = Join-Path $PSScriptRoot "run-generate.bat"
$action = New-ScheduledTaskAction -Execute $bat -WorkingDirectory $PSScriptRoot
$triggers = @(
  (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME),
  (New-ScheduledTaskTrigger -Daily -At "12:30")
)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1)
Register-ScheduledTask -TaskName "EnglishTeacherBot-Generate" -Action $action -Trigger $triggers -Settings $settings -Description "영어 쉐도잉 수업 7일치 미리 생성 후 GitHub 업로드" -Force
Write-Host "등록 완료: 작업 스케줄러 > EnglishTeacherBot-Generate"
