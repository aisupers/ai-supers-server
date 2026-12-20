# AIsupers 连接器一行安装（Windows PowerShell）：irm https://aisupers.app/connect/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$PubPem = @'
__CONNECTOR_PUB_PEM__
'@
function Die($m) { Write-Host "✗ $m" -ForegroundColor Red; exit 1 }
if ($PubPem -notmatch 'BEGIN') { Die '这份安装脚本没有盖发版公钥，不能用。请从 https://aisupers.app/connect/install.ps1 重新下载。' }
$Base = if ($env:AISUPERS_CONNECT_BASE) { $env:AISUPERS_CONNECT_BASE } else { 'https://ai.aisupers.app/connect' }   # 文件在工作台 R2（官网 aisupers.app/connect/install.ps1 302 过来）
$Mirror = 'https://dl-cn.dlxai.ai/connect'
$Arch = switch ($env:PROCESSOR_ARCHITECTURE) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { Die "不认识这个 CPU 架构：$env:PROCESSOR_ARCHITECTURE（只支持 x64 / arm64）" } }
$Key = "win32-$Arch"
$Home2 = if ($env:AISUPERS_CONNECTOR_HOME) { $env:AISUPERS_CONNECTOR_HOME } else { Join-Path $env:LOCALAPPDATA 'AIsupers\connector' }
$PinnedNodeVersion = '22.24.0'
$PinnedNodeSha256 = @{
  'x64'   = '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'  # node-v22.24.0-win-x64.zip
  'arm64' = '05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61'  # node-v22.24.0-win-arm64.zip
}
$Tmp = Join-Path ([IO.Path]::GetTempPath()) ("aisupers-" + [Guid]::NewGuid().ToString('N')); New-Item -ItemType Directory $Tmp | Out-Null
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  function Fetch($u, $o, $t = 120) { Invoke-WebRequest -UseBasicParsing -Uri $u -OutFile $o -TimeoutSec $t }
  try { Fetch "$Base/latest.json" "$Tmp\latest.json" 8; Fetch "$Base/latest.json.sig" "$Tmp\latest.json.sig" 8 }
  catch {
    if ($env:AISUPERS_CONNECT_BASE) { Die "拿不到下载清单（$Base/latest.json），检查网络后再试" }
    try { Fetch "$Mirror/latest.json" "$Tmp\latest.json" 20; Fetch "$Mirror/latest.json.sig" "$Tmp\latest.json.sig" 20; $Base = $Mirror; Write-Host '· 主站慢，改走国内镜像' } catch { Die '拿不到下载清单，检查网络后再试' }
  }
  function Find-SystemNode {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if (-not $cmd) { return $null }
    try { $major = & $cmd.Source -p 'process.versions.node.split(".")[0]' 2>$null } catch { return $null }
    if ($LASTEXITCODE -ne 0 -or -not $major) { return $null }
    if ([int]$major -ge 22) { return $cmd.Source }
    return $null
  }
  function Install-PrivateNode {
    $Sha = $PinnedNodeSha256[$Arch]
    if (-not $Sha) { Write-Host "! 没有 $Arch 架构写死的 node 指纹，没法给连接器自己装 node；装好系统 node 22 以上再重跑这行命令" -ForegroundColor Yellow; return $null }
    $DirName = "node-v$PinnedNodeVersion-win-$Arch"
    $NodeRoot = Join-Path $Home2 'node'
    $Exe = Join-Path (Join-Path $NodeRoot $DirName) 'node.exe'
    if (Test-Path $Exe) { return $Exe }   # 之前装过同一个写死的版本，不重装
    $ZipName = "$DirName.zip"
    $ZipPath = Join-Path $Tmp $ZipName
    Write-Host "· 没找到系统装的 node 22 以上，给连接器自己装一份 node v$PinnedNodeVersion（只放连接器自己目录，不进系统 PATH）…"
    try { Fetch "https://nodejs.org/dist/v$PinnedNodeVersion/$ZipName" $ZipPath 120 }
    catch { Write-Host "! 下载私有 node 失败（网络问题），这一轮先跳过——少验一层签名，装连接器本体如果要 node 会在那一步停" -ForegroundColor Yellow; return $null }
    $Got = (Get-FileHash -Algorithm SHA256 $ZipPath).Hash.ToLower()
    if ($Got -ne $Sha) { Die "node 安装包的文件指纹不对（要 $Sha，拿到 $Got），已停，什么都没装" }
    New-Item -ItemType Directory -Force $NodeRoot | Out-Null
    Expand-Archive -Path $ZipPath -DestinationPath $NodeRoot -Force
    if (-not (Test-Path $Exe)) { Write-Host "! 解压出来的目录不是预期的 $DirName，没法用这份 node" -ForegroundColor Yellow; return $null }
    return $Exe
  }
  $NodeExe = Find-SystemNode
  if (-not $NodeExe) { $NodeExe = Install-PrivateNode }
  $Verified = $false
  if ($NodeExe) {
    Set-Content -Path "$Tmp\pub.pem" -Value $PubPem -NoNewline -Encoding ascii
    $js = 'const c=require("crypto"),f=require("fs"),[p,m,s]=process.argv.slice(-3);process.exit(c.verify(null,f.readFileSync(m),c.createPublicKey(f.readFileSync(p)),Buffer.from(f.readFileSync(s,"utf8").trim(),"base64"))?0:1)'
    Set-Content -Path "$Tmp\verify.js" -Value $js -NoNewline -Encoding ascii
    & $NodeExe "$Tmp\verify.js" "$Tmp\pub.pem" "$Tmp\latest.json" "$Tmp\latest.json.sig"
    if ($LASTEXITCODE -ne 0) { Die '下载清单的签名不对（可能被篡改），已停，什么都没装' }
    $Verified = $true
  }
  $M = Get-Content "$Tmp\latest.json" -Raw | ConvertFrom-Json
  $F = $M.files.$Key
  if (-not $F) { Die "这一版还没有 $Key 的安装包" }
  $Url = if ($env:AISUPERS_CONNECT_BASE) { "$Base/$($M.version)/$($F.file)" } elseif ($Base -eq $Mirror -and $F.url_cn) { $F.url_cn } else { $F.url }
  Write-Host "· AIsupers 连接器 v$($M.version)（$Key）下载中…"
  Fetch $Url "$Tmp\$($F.file)"
  $Got = (Get-FileHash -Algorithm SHA256 "$Tmp\$($F.file)").Hash.ToLower()
  if ($Got -ne $F.sha256) { Die "下载的文件指纹不对（要 $($F.sha256)，拿到 $Got），已停，什么都没装" }
  if ($Verified) { Write-Host '· 签名（node）和文件指纹都对上了' }
  else { Write-Host '! 这一版只校验了文件指纹（sha256），没校验发版签名——系统没有 node 22 以上，给连接器自己装一份也没成（多半是网络问题）；正式签名上线后会改成系统签名校验。' -ForegroundColor Yellow }
  $App = Join-Path $Home2 "app\$($M.version)"; New-Item -ItemType Directory -Force $App | Out-Null
  $BinDir = Join-Path $env:LOCALAPPDATA 'AIsupers\bin'; New-Item -ItemType Directory -Force $BinDir | Out-Null
  if ($F.file -match '\.(tgz|tar\.gz)$') {
    if (-not $NodeExe) { Die '这一版要 node 22 以上，给连接器自己装 node 也失败了（多半是网络问题）；检查网络后重试，或自己装好 node 22 以上（https://nodejs.org）再跑这行命令' }
    tar -xzf "$Tmp\$($F.file)" -C $App --strip-components=1
    if ($LASTEXITCODE -ne 0) { Die '解压失败' }
  } else {
    Copy-Item "$Tmp\$($F.file)" "$App\aisupers-connector.exe" -Force
  }
  $Cur = Join-Path $Home2 'app\current'
  if (Test-Path $Cur) { cmd /c rmdir "$Cur" | Out-Null }
  New-Item -ItemType Junction -Path $Cur -Target $App | Out-Null
  if ($F.file -match '\.(tgz|tar\.gz)$') {
    Set-Content -Path "$BinDir\aisupers-connector.cmd" -Encoding ascii -Value "@echo off`r`n`"$NodeExe`" `"$Cur\bin\aisupers-connector.js`" %*"
  } else {
    Set-Content -Path "$BinDir\aisupers-connector.cmd" -Encoding ascii -Value "@echo off`r`n`"$Cur\aisupers-connector.exe`" %*"
  }
  $UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (($UserPath -split ';') -notcontains $BinDir) { [Environment]::SetEnvironmentVariable('Path', "$UserPath;$BinDir", 'User') }
  $Bin = "$BinDir\aisupers-connector.cmd"
  $Root = Join-Path $env:LOCALAPPDATA 'AIsupers'
  $Un = Join-Path $Root 'uninstall.ps1'
  $UnLines = @(
    "& '$Bin' uninstall --yes",
    ('$p = ([Environment]::GetEnvironmentVariable(''Path'', ''User'') -split '';'' | Where-Object { $_ -and $_ -ne ''' + $BinDir + ''' }) -join '';'''),
    '[Environment]::SetEnvironmentVariable(''Path'', $p, ''User'')',
    'Remove-Item ''HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\AISupersConnector'' -Recurse -Force -ErrorAction SilentlyContinue',
    'Start-Sleep 3',
    ('Remove-Item -LiteralPath ''' + $Root + ''' -Recurse -Force -ErrorAction SilentlyContinue')
  )
  Set-Content -Path $Un -Value $UnLines -Encoding UTF8
  $Reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\AISupersConnector'
  New-Item -Path $Reg -Force | Out-Null
  Set-ItemProperty -Path $Reg -Name DisplayName -Value 'AISupers Connector'
  Set-ItemProperty -Path $Reg -Name DisplayVersion -Value "$($M.version)"
  Set-ItemProperty -Path $Reg -Name Publisher -Value 'AISupers'
  Set-ItemProperty -Path $Reg -Name InstallLocation -Value $Root
  Set-ItemProperty -Path $Reg -Name UninstallString -Value ('powershell -NoProfile -ExecutionPolicy Bypass -File "' + $Un + '"')
  Set-ItemProperty -Path $Reg -Name NoModify -Value 1 -Type DWord
  Set-ItemProperty -Path $Reg -Name NoRepair -Value 1 -Type DWord
  Write-Host "✓ 装好了：$Bin（文件在 $App）"
  if ($env:AISUPERS_INSTALL_ONLY -eq '1') { exit 0 }
  $PairArgs = @('pair'); if ($env:AISUPERS_PLATFORM) { $PairArgs += @('--platform', $env:AISUPERS_PLATFORM) }
  & $Bin @PairArgs; if ($LASTEXITCODE -ne 0) { Die "配对没完成；以后跑 $Bin pair 再配" }
  $Admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  if ($Admin) { & $Bin autostart enable } else { Write-Host '· 不是管理员 PowerShell：先设成「登录后自动起」；要不用登录也起，用管理员 PowerShell 再跑一次 aisupers-connector autostart enable'; & $Bin autostart enable --user }
  Write-Host '✓ 连接器已经在跑了。回到 App 的「我的电脑」看它在不在线。'
} finally { Remove-Item -Recurse -Force $Tmp -ErrorAction SilentlyContinue }
