#!/usr/bin/env bash
# Yalnızca çevrimiçi Kahoot istemcisi (oyuncu ve ana kurucu girişi)
cd "$(dirname "$0")"
[ -d out ] || ./build.sh
exec java -Dfile.encoding=UTF-8 -cp out OnlineApp
