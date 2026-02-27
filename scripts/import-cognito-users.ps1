param(
  [Parameter(Mandatory = $true)]
  [string]$UserPoolId,

  [string]$UsersFile = "scripts/cognito-seed-users.json"
)

if (!(Test-Path $UsersFile)) {
  throw "Users file not found: $UsersFile"
}

$users = Get-Content $UsersFile -Raw | ConvertFrom-Json
if (!$users -or $users.Count -eq 0) {
  throw "No users found in $UsersFile"
}

$created = 0
$skipped = 0

foreach ($user in $users) {
  $fullName = "$($user.name) $($user.lastname)"
  $attrs = @(
    "Name=email,Value=$($user.email)",
    "Name=email_verified,Value=true",
    "Name=given_name,Value=$($user.name)",
    "Name=family_name,Value=$($user.lastname)",
    "Name=name,Value=$fullName",
    "Name=phone_number,Value=$($user.phone)",
    "Name=address,Value=$($user.address)",
    "Name=custom:role,Value=$($user.role)",
    "Name=custom:branch,Value=$($user.branch)"
  )

  $createOutput = aws cognito-idp admin-create-user `
    --user-pool-id $UserPoolId `
    --username $user.email `
    --temporary-password $user.password `
    --message-action SUPPRESS `
    --user-attributes $attrs 2>&1

  if ($LASTEXITCODE -ne 0) {
    $createText = ($createOutput | Out-String)
    if ($createText -match "UsernameExistsException") {
      Write-Host "[SKIP] $($user.email) already exists"
      $skipped += 1
      continue
    }
    throw "Failed to create user $($user.email): $createText"
  }

  $setPasswordOutput = aws cognito-idp admin-set-user-password `
    --user-pool-id $UserPoolId `
    --username $user.email `
    --password $user.password `
    --permanent 2>&1

  if ($LASTEXITCODE -ne 0) {
    $setPasswordText = ($setPasswordOutput | Out-String)
    throw "Failed setting password for $($user.email): $setPasswordText"
  }

  $created += 1
  Write-Host "[OK] $($user.email) ($($user.role) - $($user.branch))"
}

Write-Host ""
Write-Host "Import complete"
Write-Host "Created: $created"
Write-Host "Skipped (already exists): $skipped"
