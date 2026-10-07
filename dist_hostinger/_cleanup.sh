#!/bin/bash
PH=$HOME/domains/togatexbd.com/public_html
cd "$PH"

echo "=== Removing Windows-path junk files ==="
find . -maxdepth 1 -name 'public*' -exec rm -rfv {} +
rm -fv server.js package.json package-lock.json .env.example *.zip 2>/dev/null

echo "=== Final public_html structure ==="
ls -la "$PH"

echo "=== Upload dir ==="
ls uploads/ | wc -l
echo " files in uploads/"

echo "=== Data dir ==="
ls data/

echo "=== PHP API quick test ==="
php -r '
$f = "data/content.json";
if (file_exists($f)) {
  $d = json_decode(file_get_contents($f), true);
  echo "content.json OK, company=" . ($d["company"]["name"] ?? "n/a") . PHP_EOL;
} else {
  echo "content.json MISSING" . PHP_EOL;
}
echo "credentials.json: " . (file_exists("data/credentials.json") ? "OK" : "MISSING") . PHP_EOL;
echo "uploads writable: " . (is_writable("uploads") ? "YES" : "NO") . PHP_EOL;
echo "data writable: " . (is_writable("data") ? "YES" : "NO") . PHP_EOL;
'

echo "=== DONE ==="
