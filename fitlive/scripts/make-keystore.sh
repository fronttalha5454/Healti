#!/usr/bin/env bash
# FitLive APK imza anahtarını BİR KEZ üretir. Üretilen dosyayı kaybetme ve kimseyle paylaşma:
# aynı anahtarla imzalanmayan yeni sürüm, kurulu uygulamanın üzerine güncellenemez.
#
# Kullanım:  bash fitlive/scripts/make-keystore.sh
# Sonra GitHub → Settings → Secrets and variables → Actions'a şu 4 secret'ı ekle:
#   ANDROID_KEYSTORE_BASE64   (bu betiğin sonunda yazdırılır)
#   ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS (=fitlive), ANDROID_KEY_PASSWORD
set -euo pipefail
OUT="${1:-fitlive-release.jks}"
read -rsp "Anahtar şifresi (en az 8 karakter): " PASS; echo
keytool -genkeypair -v -keystore "$OUT" -alias fitlive -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$PASS" -keypass "$PASS" -dname "CN=FitLive, O=FitLive, C=TR"
echo
echo "ANDROID_KEYSTORE_PASSWORD = (yazdığın şifre)   ANDROID_KEY_PASSWORD = (aynı şifre)   ANDROID_KEY_ALIAS = fitlive"
echo "ANDROID_KEYSTORE_BASE64 ="
base64 -w0 "$OUT" 2>/dev/null || base64 "$OUT"
echo
