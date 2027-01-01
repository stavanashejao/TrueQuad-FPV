#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?Path to Android 36 android.jar}" "${TOOLS:?Android build tools directory}" "${ECJ:?Path to ecj.jar}" "${APEX_KEY:?Path to a local test-signing keystore}"
mkdir -p build/res/drawable-nodpi build/out build/dex
version=$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' android/AndroidManifest.xml)
rm -rf build/ota-assets
cp -R dist build/ota-assets
rm -f build/ota-assets/sw.js
rm -rf build/ota-assets/map-packs
node ota/package.js dist build/ota-assets "$version" 0
cp -R android/res/. build/res/
cp public/icon512.png build/res/drawable-nodpi/icon.png
"$TOOLS/aapt2" compile --dir build/res -o build/resources.zip
"$TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml -A build/ota-assets -o build/raw.apk build/resources.zip
java -jar "$ECJ" -nowarn -source 1.8 -target 1.8 -classpath "$ANDROID_JAR" -d build/out android/*.java
"$TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output build/dex build/out/games/apexfpv/valleys/*.class
(cd build/dex && zip -q -u ../raw.apk classes.dex)
"$TOOLS/zipalign" -f 4 build/raw.apk build/aligned.apk
if [ ! -f "$APEX_KEY" ];then
 keytool -genkeypair -keystore "$APEX_KEY" -keyalg RSA -keysize 3072 -alias apexdev -validity 3650 -dname "CN=TrueQuad FPV Local Test Build" -storepass:env APEX_PASS
fi
"$TOOLS/apksigner" sign --ks "$APEX_KEY" --ks-pass env:APEX_PASS --out build/TrueQuad-FPV.apk build/aligned.apk
"$TOOLS/apksigner" verify --verbose build/TrueQuad-FPV.apk
"$TOOLS/aapt2" dump badging build/TrueQuad-FPV.apk | sed -n "1,20p"
