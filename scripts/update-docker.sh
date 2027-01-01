#!/usr/bin/env bash
# Update-Knopf der Docker-Version: install, run oder uninstall. Der Ablauf ist in allen Spidi-Spielen gleich
# und kommt aus dem Spidi Kit (scripts/kit/update-docker.sh), hier stehen nur die Werte dieses Spiels.
set -euo pipefail

TITLE='Spidi Run'
NAME=spidi-run
PORT=8091
HOST_PORT='SPIDI_RUN_PORT 8091'

. "$(dirname "${BASH_SOURCE[0]}")/kit/update-docker.sh"
