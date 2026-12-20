#!/usr/bin/env bash
# Çevrimiçi oyun sunucusu. Seçenekler: --port 5599 --data data
cd "$(dirname "$0")"
[ -d out ] || ./build.sh
exec java -Dfile.encoding=UTF-8 -cp out egserver.Server "$@"
