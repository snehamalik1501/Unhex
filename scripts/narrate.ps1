$ErrorActionPreference = 'Stop'
$folder = Join-Path $PWD 'tmp/week24'
$lines = Get-Content -LiteralPath (Join-Path $folder 'lines.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$voice = New-Object -ComObject SAPI.SpVoice
$voices = $voice.GetVoices('Language=409')
if (!$voices.Count) { throw 'An installed English voice is required.' }
$voice.Voice = $voices.Item($voices.Count-1)
$voice.Rate = 1
for ($i=0; $i -lt $lines.Count; $i++) {
    $stream = New-Object -ComObject SAPI.SpFileStream
    $stream.Open((Join-Path $folder "$i.wav"),3,$false)
    try {
        $voice.AudioOutputStream = $stream
        $null = $voice.Speak($lines[$i],16)
    } finally { $stream.Close() }
}
