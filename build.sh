#!/usr/bin/env bash
# EnglishGame + çevrimiçi Kahoot modunu derler -> out/
set -e
cd "$(dirname "$0")"
rm -rf out && mkdir out
javac -encoding UTF-8 -Xlint:-deprecation -d out src/EnglishGame.java src/Online*.java src/egcommon/*.java src/egserver/*.java
echo "Derleme tamam: out/"
