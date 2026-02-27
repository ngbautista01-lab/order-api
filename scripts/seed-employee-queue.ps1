param(
  [Parameter(Mandatory = $true)]
  [string]$QueueUrl,

  [int]$PerBranch = 6,

  [switch]$PurgeFirst
)

$branches = @("NORTH", "SOUTH", "EAST", "WEST", "CENTRAL")

if ($PurgeFirst) {
  Write-Host "Purging queue: $QueueUrl"
  aws sqs purge-queue --queue-url $QueueUrl | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to purge queue"
  }
  Write-Host "Waiting 60 seconds after purge..."
  Start-Sleep -Seconds 60
}

$sent = 0

foreach ($branch in $branches) {
  for ($i = 1; $i -le $PerBranch; $i++) {
    $employeeId = ("emp-{0}-{1:D2}" -f $branch.ToLower(), $i)
    $messageBody = "{`"employeeId`":`"$employeeId`",`"branch`":`"$branch`"}"

    aws sqs send-message `
      --queue-url $QueueUrl `
      --message-body $messageBody | Out-Null

    if ($LASTEXITCODE -ne 0) {
      throw "Failed to send message for $employeeId ($branch)"
    }

    $sent += 1
    Write-Host "[OK] $employeeId ($branch)"
  }
}

Write-Host ""
Write-Host "Queue seed complete."
Write-Host "Messages sent: $sent"
Write-Host "Branches: $($branches -join ', ')"
