#!/usr/bin/env bash
# Mevcut EnglishGame (tüm eski modlar + "ÇEVRİMİÇİ KAHOOT" düğmesi)
cd "$(dirname "$0")"
[ -d out ] || ./build.sh
exec java -Dfile.encoding=UTF-8 -cp out EnglishGame
