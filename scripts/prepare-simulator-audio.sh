#!/bin/bash
set -euo pipefail

# This changes only the disposable Codemagic host, never an app user's device.
if [[ "$(uname -s)" != "Darwin" || -z "${CM_BUILD_DIR:-}" ]]; then
  echo "Simulator audio setup is restricted to a Codemagic macOS build." >&2
  exit 1
fi
cd "$CM_BUILD_DIR"
mkdir -p build/speech-diagnostics
system_profiler SPAudioDataType -json > build/speech-diagnostics/host-audio-before.json

# Official Homebrew packages provide a clocked output on headless build Macs.
if ! brew list --cask blackhole-2ch >/dev/null 2>&1; then
  brew install --cask blackhole-2ch
fi
if ! command -v SwitchAudioSource >/dev/null 2>&1; then
  brew install switchaudio-osx
fi

# Load the HAL driver before booting the simulator. coreaudiod restarts via launchd.
sudo -n killall coreaudiod || true
available=false
for attempt in {1..30}; do
  if SwitchAudioSource -a -t output | grep -Fxq 'BlackHole 2ch'; then
    available=true
    break
  fi
  sleep 1
done
if [[ "$available" != "true" ]]; then
  system_profiler SPAudioDataType > build/speech-diagnostics/host-audio-setup-error.txt
  echo "BlackHole output did not become available; refusing to run an unclocked audio test." >&2
  exit 1
fi

SwitchAudioSource -s 'BlackHole 2ch' -t output
SwitchAudioSource -s 'BlackHole 2ch' -t system
SwitchAudioSource -c -t output > build/speech-diagnostics/host-audio-output.txt
if [[ "$(cat build/speech-diagnostics/host-audio-output.txt)" != 'BlackHole 2ch' ]]; then
  echo "The build host did not select its virtual audio output." >&2
  exit 1
fi
system_profiler SPAudioDataType -json > build/speech-diagnostics/host-audio-after.json
echo "Clocked simulator output selected: BlackHole 2ch"
