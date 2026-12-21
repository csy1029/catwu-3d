param(
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $ScriptDir
$PlayPage = Join-Path $Root 'tools\play.html'
$GamePage = Join-Path $Root 'index.html'
$QrScript = Join-Path $Root 'assets\qrcode.js'
$ThreeScript = Join-Path $Root 'vendor\three.min.js'
$AudioFile = Join-Path $Root 'assets\laowu.mp3'
$AudioAlt = Join-Path $Root 'laowu.mp3'

$required = @($PlayPage, $GamePage, $QrScript, $ThreeScript)
foreach ($file in $required) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
        Write-Host ('Missing required file: ' + $file) -ForegroundColor Red
        exit 1
    }
}

function Get-LanAddresses {
    $found = New-Object System.Collections.ArrayList
    foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($nic.OperationalStatus -ne [System.Net.NetworkInformation.OperationalStatus]::Up) { continue }
        $type = $nic.NetworkInterfaceType
        if ($type -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Loopback -or $type -eq [System.Net.NetworkInformation.NetworkInterfaceType]::Tunnel) { continue }
        foreach ($ua in $nic.GetIPProperties().UnicastAddresses) {
            if ($ua.Address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { continue }
            $ip = $ua.Address.IPAddressToString
            if ($ip -eq '127.0.0.1' -or $ip.StartsWith('169.254.')) { continue }
            $isPrivate = $ip -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
            if (-not $isPrivate) { continue }
            if (-not $found.Contains($ip)) { [void]$found.Add($ip) }
        }
    }
    $sorted = New-Object System.Collections.ArrayList
    foreach ($prefix in @('192.168.', '10.')) {
        foreach ($ip in $found) {
            if ($ip.StartsWith($prefix) -and -not $sorted.Contains($ip)) { [void]$sorted.Add($ip) }
        }
    }
    foreach ($ip in $found) {
        if ($ip -match '^172\.' -and -not $sorted.Contains($ip)) { [void]$sorted.Add($ip) }
    }
    return $sorted.ToArray()
}

function Send-Response {
    param(
        [System.IO.Stream]$Stream,
        [int]$StatusCode,
        [string]$Reason,
        [string]$ContentType,
        [byte[]]$Body,
        [bool]$HeadOnly
    )
    if ($null -eq $Body) { $Body = [byte[]]@() }
    $header = 'HTTP/1.1 ' + $StatusCode + ' ' + $Reason + "`r`n" +
              'Content-Type: ' + $ContentType + "`r`n" +
              'Content-Length: ' + $Body.Length + "`r`n" +
              "Cache-Control: no-store, max-age=0`r`n" +
              "X-Content-Type-Options: nosniff`r`n" +
              "Referrer-Policy: no-referrer`r`n" +
              "Connection: close`r`n`r`n"
    $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($header)
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if (-not $HeadOnly -and $Body.Length -gt 0) {
        $Stream.Write($Body, 0, $Body.Length)
    }
    $Stream.Flush()
}

function Send-TextError {
    param(
        [System.IO.Stream]$Stream,
        [int]$StatusCode,
        [string]$Reason,
        [string]$Message,
        [bool]$HeadOnly
    )
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Message)
    Send-Response -Stream $Stream -StatusCode $StatusCode -Reason $Reason -ContentType 'text/plain; charset=utf-8' -Body $bytes -HeadOnly $HeadOnly
}

function Handle-Client {
    param(
        [System.Net.Sockets.TcpClient]$Client,
        [string]$InfoJson
    )
    $stream = $null
    $reader = $null
    try {
        $Client.ReceiveTimeout = 4000
        $Client.SendTimeout = 4000
        $stream = $Client.GetStream()
        $reader = [System.IO.StreamReader]::new($stream, [System.Text.Encoding]::ASCII, $false, 2048, $true)
        $requestLine = $reader.ReadLine()
        if ([string]::IsNullOrWhiteSpace($requestLine)) { return }

        while ($true) {
            $line = $reader.ReadLine()
            if ($null -eq $line -or $line.Length -eq 0) { break }
        }

        $parts = $requestLine -split ' '
        if ($parts.Length -lt 2) {
            Send-TextError -Stream $stream -StatusCode 400 -Reason 'Bad Request' -Message 'Bad request' -HeadOnly $false
            return
        }
        $method = $parts[0].ToUpperInvariant()
        $headOnly = ($method -eq 'HEAD')
        if ($method -ne 'GET' -and $method -ne 'HEAD') {
            Send-TextError -Stream $stream -StatusCode 405 -Reason 'Method Not Allowed' -Message 'Method not allowed' -HeadOnly $false
            return
        }

        $rawTarget = $parts[1]
        $path = ($rawTarget -split '\?', 2)[0]
        if ($path.Length -eq 0) { $path = '/' }
        try { $path = [System.Uri]::UnescapeDataString($path) } catch { }
        $routePath = $path.ToLowerInvariant()

        if ($routePath -eq '/api/info') {
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($InfoJson)
            Send-Response -Stream $stream -StatusCode 200 -Reason 'OK' -ContentType 'application/json; charset=utf-8' -Body $bytes -HeadOnly $headOnly
            return
        }

        if ($routePath -eq '/favicon.ico') {
            Send-Response -Stream $stream -StatusCode 204 -Reason 'No Content' -ContentType 'image/x-icon' -Body ([byte[]]@()) -HeadOnly $headOnly
            return
        }

        $file = $null
        $contentType = 'application/octet-stream'
        switch ($routePath) {
            '/' { $file = $PlayPage; $contentType = 'text/html; charset=utf-8'; break }
            '/play.html' { $file = $PlayPage; $contentType = 'text/html; charset=utf-8'; break }
            '/index.html' { $file = $GamePage; $contentType = 'text/html; charset=utf-8'; break }
            '/assets/qrcode.js' { $file = $QrScript; $contentType = 'application/javascript; charset=utf-8'; break }
            '/vendor/three.min.js' { $file = $ThreeScript; $contentType = 'application/javascript; charset=utf-8'; break }
            '/vendor/peerjs.min.js' {
                $candidate = Join-Path $Root 'vendor\peerjs.min.js'
                if (Test-Path -LiteralPath $candidate -PathType Leaf) {
                    $file = $candidate
                    $contentType = 'application/javascript; charset=utf-8'
                }
                break
            }
            '/config/network-config.js' {
                $candidate = Join-Path $Root 'config\network-config.js'
                if (Test-Path -LiteralPath $candidate -PathType Leaf) {
                    $file = $candidate
                    $contentType = 'application/javascript; charset=utf-8'
                }
                break
            }
            '/assets/laowu.mp3' {
                if (Test-Path -LiteralPath $AudioFile -PathType Leaf) {
                    $file = $AudioFile
                    $contentType = 'audio/mpeg'
                }
                break
            }
            '/laowu.mp3' {
                if (Test-Path -LiteralPath $AudioFile -PathType Leaf) {
                    $file = $AudioFile
                    $contentType = 'audio/mpeg'
                }
                break
            }
            default {
                if ($routePath -like '/assets/*') {
                    $rel = $routePath.TrimStart('/').Replace('/', '\')
                    $candidate = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))
                    $assetsRoot = [System.IO.Path]::GetFullPath((Join-Path $Root 'assets')) + '\'
                    if ($candidate.StartsWith($assetsRoot, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                        $file = $candidate
                        switch ([System.IO.Path]::GetExtension($candidate).ToLowerInvariant()) {
                            '.mp3' { $contentType = 'audio/mpeg'; break }
                            '.js'  { $contentType = 'application/javascript; charset=utf-8'; break }
                            '.txt' { $contentType = 'text/plain; charset=utf-8'; break }
                            default { $contentType = 'application/octet-stream'; break }
                        }
                    }
                } elseif ($routePath -like '/src/*') {
                    $rel = $routePath.TrimStart('/').Replace('/', '\')
                    $candidate = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))
                    $srcRoot = [System.IO.Path]::GetFullPath((Join-Path $Root 'src')) + '\'
                    if ($candidate.StartsWith($srcRoot, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                        $file = $candidate
                        switch ([System.IO.Path]::GetExtension($candidate).ToLowerInvariant()) {
                            '.css' { $contentType = 'text/css; charset=utf-8'; break }
                            '.js'  { $contentType = 'application/javascript; charset=utf-8'; break }
                            default { $contentType = 'application/octet-stream'; break }
                        }
                    }
                }
            }
        }

        if ($null -eq $file) {
            Send-TextError -Stream $stream -StatusCode 404 -Reason 'Not Found' -Message 'Not found' -HeadOnly $headOnly
            return
        }

        $bytes = [System.IO.File]::ReadAllBytes($file)
        Send-Response -Stream $stream -StatusCode 200 -Reason 'OK' -ContentType $contentType -Body $bytes -HeadOnly $headOnly
    } catch {
        # The browser may close a connection early; ignore that.
    } finally {
        if ($null -ne $reader) { try { $reader.Dispose() } catch { } }
        if ($null -ne $stream) { try { $stream.Dispose() } catch { } }
        try { $Client.Close() } catch { }
    }
}

$addresses = @(Get-LanAddresses)
$listener = $null
$port = 0
$candidate = $null
for ($p = 8123; $p -le 8140; $p++) {
    $candidate = $null
    try {
        $candidate = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $p)
        $candidate.Start()
        $listener = $candidate
        $port = $p
        break
    } catch {
        if ($null -ne $candidate) { try { $candidate.Stop() } catch { } }
    }
}
if ($null -eq $listener) {
    Write-Host 'No free port was found between 8123 and 8140.' -ForegroundColor Red
    Write-Host 'Close any other copy of this launcher and try again.' -ForegroundColor Red
    exit 1
}

$portNumber = $port
$addressJson = ($addresses | ForEach-Object { '"' + $_ + '"' }) -join ','
$infoJson = '{"port":' + $portNumber + ',"addresses":[' + $addressJson + ']}'
$launcherUrl = 'http://127.0.0.1:' + $portNumber + '/play.html'

try {
    Write-Host ''
    Write-Host '  Lao Wu - phone + PC click-to-play server' -ForegroundColor Yellow
    Write-Host ('  PC launcher : ' + $launcherUrl)
    if ($addresses.Count -gt 0) {
        foreach ($ip in $addresses) {
            Write-Host ('  Phone URL   : http://' + $ip + ':' + $portNumber + '/index.html')
        }
    } else {
        Write-Host '  Phone URL   : no LAN IPv4 address detected' -ForegroundColor DarkYellow
    }
    Write-Host ''
    Write-Host '  Keep this window OPEN while playing. Close it to stop the server.' -ForegroundColor Cyan
    Write-Host '  If Windows Firewall asks, allow access on Private networks.' -ForegroundColor DarkGray
    Write-Host ''

    if (-not $NoBrowser) {
        try {
            Start-Process $launcherUrl
        } catch {
            Write-Host ('  Open this URL manually in your browser: ' + $launcherUrl) -ForegroundColor Yellow
        }
    }

    while ($true) {
        $client = $listener.AcceptTcpClient()
        Handle-Client -Client $client -InfoJson $infoJson
    }
} finally {
    if ($null -ne $listener) { try { $listener.Stop() } catch { } }
}
