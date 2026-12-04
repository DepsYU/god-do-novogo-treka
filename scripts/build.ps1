#requires -Version 7.0
$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$outputDirectory = Join-Path $projectRoot 'dist'
[System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null

$runtimeFiles = Get-ChildItem -LiteralPath (Join-Path $projectRoot 'src') -Recurse -File |
    Where-Object { $_.Extension -in '.js', '.css' }
$expectedAudio = @('first-draft-voice.wav', 'kitchen-voice.wav', 'train.wav', 'tram-voice.wav')
$audioFiles = foreach ($asset in $expectedAudio) {
    $assetPath = Join-Path $projectRoot "assets/audio/$asset"
    if (-not (Test-Path -LiteralPath $assetPath -PathType Leaf)) {
        throw "Missing $asset. Run scripts/make-audio.cjs and scripts/make-voices.cjs."
    }
    Get-Item -LiteralPath $assetPath
}

$paths = @('index.html') + @(($runtimeFiles + $audioFiles) | ForEach-Object {
    [System.IO.Path]::GetRelativePath($projectRoot, $_.FullName).Replace('\', '/')
} | Sort-Object)

$indexPath = Join-Path $projectRoot 'index.html'
$indexLocal = [System.IO.File]::ReadAllText($indexPath)
$platformMarker = 'data-platform="local"'
if ([regex]::Matches($indexLocal, $platformMarker).Count -ne 1) {
    throw 'index.html must contain one local platform marker.'
}
$indexYandex = $indexLocal.Replace($platformMarker, 'data-platform="yandex"')
$entryTime = [System.DateTimeOffset]::new(2000, 1, 1, 0, 0, 0, [System.TimeSpan]::Zero)

foreach ($target in 'local', 'yandex') {
    $destination = Join-Path $outputDirectory "new-track-$target.zip"
    $staging = Join-Path $outputDirectory ([System.IO.Path]::GetRandomFileName())
    try {
        $archive = [System.IO.Compression.ZipFile]::Open($staging, 'Create')
        try {
            foreach ($path in $paths) {
                $entry = $archive.CreateEntry($path, 'Optimal')
                $entry.LastWriteTime = $entryTime
                $stream = $entry.Open()
                try {
                    if ($target -eq 'yandex' -and $path -eq 'index.html') {
                        $bytes = [System.Text.Encoding]::UTF8.GetBytes($indexYandex)
                        $stream.Write($bytes, 0, $bytes.Length)
                    } else {
                        $inputFile = [System.IO.File]::OpenRead((Join-Path $projectRoot $path))
                        try {
                            $inputFile.CopyTo($stream)
                        } finally {
                            $inputFile.Dispose()
                        }
                    }
                } finally {
                    $stream.Dispose()
                }
            }
        } finally {
            $archive.Dispose()
        }
        [System.IO.File]::Move($staging, $destination, $true)
    } finally {
        [System.IO.File]::Delete($staging)
    }

    $audit = [System.IO.Compression.ZipFile]::OpenRead($destination)
    try {
        $unpackedBytes = ($audit.Entries | Measure-Object -Property Length -Sum).Sum
        $zipBytes = (Get-Item -LiteralPath $destination).Length
        Write-Output "[${target}] zip=$zipBytes bytes, unpacked=$unpackedBytes bytes, files=$($audit.Entries.Count)"
        foreach ($entry in ($audit.Entries | Sort-Object Length -Descending | Select-Object -First 4)) {
            Write-Output "  $($entry.Length) bytes  $($entry.FullName)"
        }
    } finally {
        $audit.Dispose()
    }
}
