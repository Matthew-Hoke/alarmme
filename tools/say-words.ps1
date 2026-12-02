# tools/say-words.ps1: says each sung word with Windows' built-in voice, one WAV file per word.
# Run by tools/make-vocals.mjs, which turns the WAVs into the small data in vocals.js.
# The WAVs stay on this PC (tools/.words is git-ignored); only the derived data is published.
# Local only: uses the speech voice that comes with Windows; nothing is downloaded or sent.
param(
  [Parameter(Mandatory = $true)][string]$Words,   # comma-separated, letters and apostrophes only
  [Parameter(Mandatory = $true)][string]$Out
)
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
foreach ($w in ($Words -split ',')) {
  if ($w -notmatch "^[a-z']{1,16}$") { throw "bad word: $w" }
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $s.SelectVoice('Microsoft David Desktop')
    $s.Rate = 1
    $s.SetOutputToWaveFile((Join-Path $Out "$w.wav"), $fmt)
    $s.Speak($w)
  } finally { $s.Dispose() }
}
