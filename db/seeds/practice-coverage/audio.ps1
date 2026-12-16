param([Parameter(Mandatory=$true)][string]$JobsFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$jobs = Get-Content -LiteralPath $JobsFile -Raw -Encoding UTF8 | ConvertFrom-Json
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(24000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
try {
  foreach ($job in $jobs) {
    if (Test-Path -LiteralPath $job.raw) { throw "Unfinished raw audio requires inspection: $($job.raw)" }
    $stream = New-Object System.IO.MemoryStream
    try {
      $speaker.SetOutputToAudioStream($stream, $format)
      $timings = @()
      foreach ($turn in $job.turns) {
        $voice = if ($turn.voice -eq 'MALE') { 'Microsoft David Desktop' } else { 'Microsoft Zira Desktop' }
        $speaker.SelectVoice($voice)
        $speaker.Rate = 0
        $start = $stream.Length / 48000.0
        $speaker.Speak([string]$turn.text)
        $end = $stream.Length / 48000.0
        if ($end -le $start) { throw 'Empty speech output' }
        $timings += @{ start_time = $start; end_time = $end; duration_seconds = ($end - $start) }
      }
      $speaker.SetOutputToNull()
      [System.IO.File]::WriteAllBytes($job.raw, $stream.ToArray())
      @{ timings = $timings; pcm_duration_seconds = ($stream.Length / 48000.0) } | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $job.timing -Encoding UTF8
    } finally { $stream.Dispose() }
  }
} finally { $speaker.Dispose() }
