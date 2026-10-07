#!/bin/bash
PH=$HOME/domains/togatexbd.com/public_html
CREDS=$PH/data/credentials.json

echo "=== Raw credentials.json ==="
cat "$CREDS"
echo ""

echo "=== Hex dump ==="
xxd "$CREDS"

echo "=== PHP parse test ==="
php -r "
\$c = json_decode(file_get_contents('$CREDS'), true);
echo 'username='.var_export(\$c['username'],true).PHP_EOL;
echo 'password='.var_export(\$c['password'],true).PHP_EOL;
echo 'password_strlen='.strlen(\$c['password']).PHP_EOL;
echo 'password_hex='.bin2hex(\$c['password']).PHP_EOL;
// Test direct comparison
\$input = 'Dhakagreen&1976';
echo 'direct_match='.(\$input === \$c['password'] ? 'YES' : 'NO').PHP_EOL;
"
