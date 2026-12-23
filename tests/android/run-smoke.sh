#!/usr/bin/env bash
# Prueba de humo en un emulador Android real (ejecutada en GitHub Actions).
# Instala el APK, abre la app, conecta Playwright al WebView (API _android) y recorre los flujos.
set -euo pipefail
APK=${1:-android/app/build/outputs/apk/debug/app-debug.apk}
PKG=app.quotemaker.mobile
OUT=${2:-android-evidence}
mkdir -p "$OUT"

adb wait-for-device

# Registro del sistema durante toda la prueba: si algo falla, se muestran las líneas útiles.
adb logcat -c || true
adb logcat -v threadtime -b main,system,events > "$OUT/logcat.txt" 2>/dev/null &
LOGCAT_PID=$!
report() {
  code=$?
  kill "$LOGCAT_PID" 2>/dev/null || true
  # Siempre: qué le pasó al proceso de la app (relanzamientos, cierres, fallos), aunque la prueba pase.
  echo "::group::Eventos del proceso de la app"
  grep -E "(wm_relaunch|am_proc_died|am_proc_start|am_kill|am_crash|am_anr|FATAL|AndroidRuntime).*$PKG|$PKG.*(died|crash|Killing)" "$OUT/logcat.txt" | tail -40 || true
  echo "::endgroup::"
  if [ "$code" -ne 0 ]; then
    echo "::group::Diagnóstico: registro del sistema (filtrado)"
    grep -E -i "wm_relaunch|relaunch|config changes|wm_on_(create|destroy|restart)_called|am_proc_died|am_kill|lowmemorykiller|lmkd|render process|renderer|FATAL|ANR in|overlaymanager|navbar|Capacitor" "$OUT/logcat.txt" \
      | grep -v -E "Capacitor/Console" | tail -250 || true
    echo "::endgroup::"
  fi
}
trap report EXIT

adb shell settings put global window_animation_scale 0 || true
adb shell settings put global transition_animation_scale 0 || true
adb shell settings put global animator_duration_scale 0 || true
# Sin carteles del sistema («Pixel Launcher no responde») encima de las fotos: el emulador recién
# arrancado a veces tarda con el launcher y Android tapa la app con ese aviso.
adb shell settings put global hide_error_dialogs 1 || true
adb install -r -g "$APK"

# Esperar a que Android termine lo que hace después del arranque (difusiones de inicio, overlays de
# la barra de navegación, apps del sistema que se actualizan). Si la app abre en medio de eso, Android
# relanza su actividad y deja un WebView viejo fuera de pantalla (ver smoke.mjs). Se espera a que las
# difusiones terminen y a que el registro pase 8 s sin cambios de configuración (tope: 90 s).
timeout 120 adb shell am wait-for-broadcast-idle >/dev/null 2>&1 || echo "Aviso: wait-for-broadcast-idle no terminó"
SETTLE='wm_relaunch|configuration_changed|OverlayManager.*(setEnabled|setHighestPriority)|am_kill .*,change '
last=-1; quiet=0
for s in $(seq 1 90); do
  n=$(grep -c -E "$SETTLE" "$OUT/logcat.txt" || true)
  if [ "$n" = "$last" ]; then quiet=$((quiet + 1)); else quiet=0; last=$n; fi
  [ "$quiet" -ge 8 ] && break
  sleep 1
done
echo "Sistema estable tras ${s} s (${last} cambios de configuración vistos)"

launch() {
  adb shell am start -W -n "$PKG/.MainActivity"
  sleep 3
}

# Tope por fase: si algo se traba (sin error), la prueba falla con su diagnóstico en vez de colgarse.
launch
timeout 420 node tests/android/smoke.mjs phase1 "$OUT"

# Persistencia: cerrar la app por completo y volver a abrir
adb shell am force-stop "$PKG"
sleep 2
launch
timeout 300 node tests/android/smoke.mjs phase2 "$OUT"

{ echo "APK: $(stat -c%s "$APK") bytes"; adb shell dumpsys package "$PKG" | grep -E "versionName|targetSdk|minSdk"; } | tee "$OUT/package-info.txt"
echo "Prueba de humo Android OK"
