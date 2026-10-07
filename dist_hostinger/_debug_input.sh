#!/bin/bash
# Upload a tiny debug file and test php://input on the actual web server
PH=$HOME/domains/togatexbd.com/public_html

cat > $PH/api/_debug.php << 'PHPEOF'
<?php
$raw = file_get_contents('php://input');
$post = $_POST;
$server_ct = $_SERVER['CONTENT_TYPE'] ?? 'none';
echo json_encode([
  'raw_len' => strlen($raw),
  'raw_preview' => substr($raw, 0, 100),
  'post_keys' => array_keys($post),
  'content_type' => $server_ct,
  'request_method' => $_SERVER['REQUEST_METHOD'],
  'sapi' => php_sapi_name(),
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
PHPEOF

echo "Debug file created. Testing via curl..."
sleep 2
curl -sk -m 15 -X POST -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Dhakagreen&1976"}' \
  https://togatexbd.com/api/_debug.php
echo ""
echo "---"
# Clean up debug file after test
rm $PH/api/_debug.php
echo "Debug file removed."
