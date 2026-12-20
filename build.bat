@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist out rmdir /s /q out
mkdir out
javac -encoding UTF-8 -Xlint:-deprecation -d out src\EnglishGame.java src\OnlineApp.java src\OnlineAdmin.java src\OnlineUI.java src\egcommon\*.java src\egserver\*.java
if errorlevel 1 (echo DERLEME HATASI & pause & exit /b 1)
echo Derleme tamam: out\
