#!/bin/bash
PH=$HOME/domains/togatexbd.com/public_html

echo "=== Simulating API login with correct password ==="
php -r "
chdir('$PH');

// Simulate what api/index.php does
\$raw = '{\"username\":\"admin\",\"password\":\"Dhakagreen&1976\"}';
\$input = json_decode(\$raw, true);
echo 'Decoded: '.var_export(\$input, true).PHP_EOL;

\$username = trim(\$input['username'] ?? '');
\$password = trim(\$input['password'] ?? '');
echo 'username='.var_export(\$username,true).PHP_EOL;
echo 'password='.var_export(\$password,true).PHP_EOL;

\$creds = json_decode(file_get_contents('data/credentials.json'), true);
echo 'stored username='.var_export(\$creds['username'],true).PHP_EOL;
echo 'stored password='.var_export(\$creds['password'],true).PHP_EOL;

echo 'username match: '.(\$username === \$creds['username'] ? 'YES' : 'NO').PHP_EOL;
echo 'password match: '.(\$password === \$creds['password'] ? 'YES' : 'NO').PHP_EOL;
"

echo ""
echo "=== Check if php://input works on this server ==="
php -r "
\$_SERVER['REQUEST_METHOD'] = 'POST';
// Test writing/reading from temp stream
\$test = 'test_input';
echo 'php_sapi='.php_sapi_name().PHP_EOL;
// Check allow_url_fopen
echo 'allow_url_fopen='.ini_get('allow_url_fopen').PHP_EOL;
echo 'always_populate_raw_post_data='.ini_get('always_populate_raw_post_data').PHP_EOL;
"

echo ""
echo "=== Check CSP header - could it be blocking? ==="
curl -sk -m 10 -X POST -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Dhakagreen&1976"}' \
  http://localhost/api/admin/login 2>&1 | head -30
