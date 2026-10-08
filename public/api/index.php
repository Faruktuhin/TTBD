<?php
/**
 * TogatexBD CMS - PHP API Router for Hostinger Business Web Hosting
 * Replicates the Node.js Express API endpoints with identical JSON schemas & security.
 */

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('X-XSS-Protection: 1; mode=block');
header('Referrer-Policy: strict-origin-when-cross-origin');

// Paths setup (data folder is one level up or sibling depending on deployment)
$ROOT_DIR = dirname(__DIR__);
$DATA_DIR = $ROOT_DIR . '/data';
if (!is_dir($DATA_DIR)) {
    mkdir($DATA_DIR, 0755, true);
}

$UPLOADS_DIR = $ROOT_DIR . '/uploads';
if (!is_dir($UPLOADS_DIR)) {
    // If public/uploads exists
    if (is_dir($ROOT_DIR . '/public/uploads')) {
        $UPLOADS_DIR = $ROOT_DIR . '/public/uploads';
    } else {
        mkdir($UPLOADS_DIR, 0755, true);
    }
}

$CONTENT_FILE = $DATA_DIR . '/content.json';
$SUBMISSIONS_FILE = $DATA_DIR . '/submissions.json';
$CREDENTIALS_FILE = $DATA_DIR . '/credentials.json';
$SESSIONS_FILE = $DATA_DIR . '/sessions.json';
$ANALYTICS_FILE = $DATA_DIR . '/analytics.json';

// Initialize default content if missing
if (!file_exists($CONTENT_FILE)) {
    $defaultContent = $ROOT_DIR . '/data-default/content.json';
    if (file_exists($defaultContent)) {
        copy($defaultContent, $CONTENT_FILE);
    }
}

// Initialize default uploads if missing
$defaultUploads = $ROOT_DIR . '/public/uploads-default';
if (!is_dir($defaultUploads)) {
    $defaultUploads = $ROOT_DIR . '/uploads-default';
}
if (is_dir($defaultUploads)) {
    $existing = array_diff(scandir($UPLOADS_DIR), ['.', '..', '.gitkeep']);
    if (empty($existing)) {
        foreach (scandir($defaultUploads) as $f) {
            if ($f !== '.' && $f !== '..') {
                copy($defaultUploads . '/' . $f, $UPLOADS_DIR . '/' . $f);
            }
        }
    }
}

// Initialize submissions file
if (!file_exists($SUBMISSIONS_FILE)) {
    file_put_contents($SUBMISSIONS_FILE, json_encode([], JSON_PRETTY_PRINT));
}

// Initialize credentials file
if (!file_exists($CREDENTIALS_FILE)) {
    $initialCreds = [
        'username' => getenv('ADMIN_USERNAME') ?: 'admin',
        'password' => getenv('ADMIN_PASSWORD') ?: 'admin123'
    ];
    file_put_contents($CREDENTIALS_FILE, json_encode($initialCreds, JSON_PRETTY_PRINT));
}

// Helper functions
function sendJson($data, $statusCode = 200) {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

function getJsonInput() {
    // Try php://input first (standard JSON POST)
    $raw = file_get_contents('php://input');
    if ($raw && strlen($raw) > 0) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) return $decoded;
    }
    // Fallback: try HTTP_RAW_POST_DATA (older PHP / some SAPIs)
    if (!empty($GLOBALS['HTTP_RAW_POST_DATA'])) {
        $decoded = json_decode($GLOBALS['HTTP_RAW_POST_DATA'], true);
        if (is_array($decoded)) return $decoded;
    }
    // Fallback: $_POST (form-encoded)
    if (!empty($_POST)) return $_POST;
    return [];
}

function getBearerToken() {
    $headers = null;
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $headers = trim($_SERVER['HTTP_AUTHORIZATION']);
    } elseif (isset($_SERVER['Authorization'])) {
        $headers = trim($_SERVER['Authorization']);
    } elseif (function_exists('apache_request_headers')) {
        $reqHeaders = apache_request_headers();
        if (isset($reqHeaders['Authorization'])) {
            $headers = trim($reqHeaders['Authorization']);
        } elseif (isset($reqHeaders['authorization'])) {
            $headers = trim($reqHeaders['authorization']);
        }
    }
    
    if ($headers && preg_match('/Bearer\s(\S+)/i', $headers, $matches)) {
        return $matches[1];
    }
    return null;
}

function verifyAuth() {
    global $SESSIONS_FILE;
    $token = getBearerToken();
    if (!$token) {
        sendJson(['error' => 'Unauthorized: Missing session token'], 401);
    }
    
    $sessions = [];
    if (file_exists($SESSIONS_FILE)) {
        $sessions = json_decode(file_get_contents($SESSIONS_FILE), true) ?: [];
    }
    
    $now = time();
    if (!isset($sessions[$token]) || $sessions[$token]['expiresAt'] < $now) {
        if (isset($sessions[$token])) {
            unset($sessions[$token]);
            file_put_contents($SESSIONS_FILE, json_encode($sessions));
        }
        sendJson(['error' => 'Unauthorized: Session expired or invalid'], 401);
    }
    
    // Slide window expiration (extend by 2 hours)
    $sessions[$token]['expiresAt'] = $now + 7200;
    file_put_contents($SESSIONS_FILE, json_encode($sessions));
    return $sessions[$token]['username'];
}

// Analytics tracking helper
function recordPageView($pagePath = '/') {
    global $ANALYTICS_FILE;
    try {
        $today = date('Y-m-d');
        $ip = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        $hash = substr(hash('sha256', $ip . $today . 'ttbd_analytics_salt'), 0, 12);
        
        $isMobile = false;
        $ua = strtolower($_SERVER['HTTP_USER_AGENT'] ?? '');
        if (preg_match('/(mobile|android|iphone|ipad|tablet)/i', $ua)) {
            $isMobile = true;
        }

        $analytics = [
            'totalViews' => 0,
            'dailyStats' => [],
            'devices' => ['desktop' => 0, 'mobile' => 0],
            'lastUpdated' => date('c')
        ];

        if (file_exists($ANALYTICS_FILE)) {
            $analytics = json_decode(file_get_contents($ANALYTICS_FILE), true) ?: $analytics;
        }

        $analytics['totalViews'] = ($analytics['totalViews'] ?? 0) + 1;

        if (!isset($analytics['dailyStats'][$today])) {
            $analytics['dailyStats'][$today] = ['views' => 0, 'visitors' => []];
        }
        $analytics['dailyStats'][$today]['views'] = ($analytics['dailyStats'][$today]['views'] ?? 0) + 1;

        if (!isset($analytics['dailyStats'][$today]['visitors']) || !is_array($analytics['dailyStats'][$today]['visitors'])) {
            $analytics['dailyStats'][$today]['visitors'] = [];
        }
        if (!in_array($hash, $analytics['dailyStats'][$today]['visitors'])) {
            $analytics['dailyStats'][$today]['visitors'][] = $hash;
        }

        if (!isset($analytics['devices'])) {
            $analytics['devices'] = ['desktop' => 0, 'mobile' => 0];
        }
        if ($isMobile) {
            $analytics['devices']['mobile'] = ($analytics['devices']['mobile'] ?? 0) + 1;
        } else {
            $analytics['devices']['desktop'] = ($analytics['devices']['desktop'] ?? 0) + 1;
        }

        // Keep last 30 days
        if (count($analytics['dailyStats']) > 30) {
            ksort($analytics['dailyStats']);
            $analytics['dailyStats'] = array_slice($analytics['dailyStats'], -30, null, true);
        }

        $analytics['lastUpdated'] = date('c');
        file_put_contents($ANALYTICS_FILE, json_encode($analytics, JSON_PRETTY_PRINT));
    } catch (Exception $e) {
        // Silently catch tracking errors so content serving never fails
    }
}

// Request Routing
$method = $_SERVER['REQUEST_METHOD'];
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Normalize path: strip prefix up to /api/
$path = preg_replace('#^.*/api/?#', '', $uri);
$path = trim($path, '/');


// 1. GET /api/content
if ($method === 'GET' && $path === 'content') {
    recordPageView('/');
    if (file_exists($CONTENT_FILE)) {
        $content = json_decode(file_get_contents($CONTENT_FILE), true);
        sendJson($content);
    }
    sendJson(['error' => 'Failed to load content'], 500);
}

// 2. POST /api/content
if ($method === 'POST' && $path === 'content') {
    verifyAuth();
    $input = getJsonInput();
    if (empty($input) || !is_array($input)) {
        sendJson(['error' => 'Invalid content body'], 400);
    }
    if (file_put_contents($CONTENT_FILE, json_encode($input, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE))) {
        sendJson(['success' => true, 'message' => 'Content saved successfully']);
    }
    sendJson(['error' => 'Failed to save content'], 500);
}

// 3. GET /api/submissions
if ($method === 'GET' && $path === 'submissions') {
    verifyAuth();
    $subs = [];
    if (file_exists($SUBMISSIONS_FILE)) {
        $subs = json_decode(file_get_contents($SUBMISSIONS_FILE), true) ?: [];
    }
    sendJson($subs);
}

// 4. POST /api/submissions
if ($method === 'POST' && $path === 'submissions') {
    $input = getJsonInput();
    $name = trim($input['name'] ?? '');
    $email = trim($input['email'] ?? '');
    $subject = trim($input['subject'] ?? 'No Subject');
    $message = trim($input['message'] ?? '');
    
    if (!$name || !$email || !$message) {
        sendJson(['error' => 'Name, email, and message are required fields'], 400);
    }
    
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJson(['error' => 'Invalid email format'], 400);
    }
    
    if (strlen($name) > 100 || strlen($subject) > 150 || strlen($message) > 2000) {
        sendJson(['error' => 'Input length constraints exceeded'], 400);
    }
    
    $subs = [];
    if (file_exists($SUBMISSIONS_FILE)) {
        $subs = json_decode(file_get_contents($SUBMISSIONS_FILE), true) ?: [];
    }
    
    $newSub = [
        'id' => (string)(round(microtime(true) * 1000)),
        'name' => htmlspecialchars($name, ENT_QUOTES, 'UTF-8'),
        'email' => htmlspecialchars($email, ENT_QUOTES, 'UTF-8'),
        'subject' => htmlspecialchars($subject, ENT_QUOTES, 'UTF-8'),
        'message' => htmlspecialchars($message, ENT_QUOTES, 'UTF-8'),
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z')
    ];
    
    array_unshift($subs, $newSub);
    if (file_put_contents($SUBMISSIONS_FILE, json_encode($subs, JSON_PRETTY_PRINT))) {
        sendJson(['success' => true, 'message' => 'Submission logged successfully']);
    }
    sendJson(['error' => 'Failed to save submission'], 500);
}

// 5. DELETE /api/submissions/:id
if ($method === 'DELETE' && preg_match('#^submissions/(.+)$#', $path, $m)) {
    verifyAuth();
    $id = $m[1];
    $subs = [];
    if (file_exists($SUBMISSIONS_FILE)) {
        $subs = json_decode(file_get_contents($SUBMISSIONS_FILE), true) ?: [];
    }
    
    $initialCount = count($subs);
    $subs = array_values(array_filter($subs, function($s) use ($id) {
        return ($s['id'] ?? '') !== $id;
    }));
    
    if (count($subs) === $initialCount) {
        sendJson(['error' => 'Submission not found'], 404);
    }
    
    if (file_put_contents($SUBMISSIONS_FILE, json_encode($subs, JSON_PRETTY_PRINT))) {
        sendJson(['success' => true, 'message' => 'Submission deleted']);
    }
    sendJson(['error' => 'Failed to update submissions'], 500);
}

// 6. POST /api/admin/login
if ($method === 'POST' && ($path === 'admin/login' || $path === 'login')) {
    $input = getJsonInput();
    $username = trim($input['username'] ?? '');
    $password = trim($input['password'] ?? '');
    
    $creds = ['username' => 'admin', 'password' => 'admin123'];
    if (file_exists($CREDENTIALS_FILE)) {
        $creds = json_decode(file_get_contents($CREDENTIALS_FILE), true) ?: $creds;
    }
    
    if ($username === $creds['username'] && $password === $creds['password']) {
        $token = bin2hex(random_bytes(32));
        $sessions = [];
        if (file_exists($SESSIONS_FILE)) {
            $sessions = json_decode(file_get_contents($SESSIONS_FILE), true) ?: [];
        }
        
        // Clean up expired sessions
        $now = time();
        foreach ($sessions as $t => $s) {
            if (($s['expiresAt'] ?? 0) < $now) unset($sessions[$t]);
        }
        
        $sessions[$token] = [
            'username' => $username,
            'expiresAt' => $now + 7200 // 2 hours
        ];
        file_put_contents($SESSIONS_FILE, json_encode($sessions));
        
        sendJson(['success' => true, 'token' => $token]);
    } else {
        sendJson(['success' => false, 'message' => 'Invalid username or password'], 401);
    }
}

// 7. GET /api/admin/username
if ($method === 'GET' && $path === 'admin/username') {
    verifyAuth();
    $creds = ['username' => 'admin'];
    if (file_exists($CREDENTIALS_FILE)) {
        $creds = json_decode(file_get_contents($CREDENTIALS_FILE), true) ?: $creds;
    }
    sendJson(['username' => $creds['username']]);
}

// 8. POST /api/admin/credentials
if ($method === 'POST' && $path === 'admin/credentials') {
    verifyAuth();
    $input = getJsonInput();
    $username = trim($input['username'] ?? '');
    $password = trim($input['password'] ?? '');
    
    if (!$username || !$password) {
        sendJson(['error' => 'Username and password are required'], 400);
    }
    if (strlen($username) < 3 || strlen($password) < 6) {
        sendJson(['error' => 'Username must be at least 3 characters and password at least 6 characters'], 400);
    }
    
    $creds = [
        'username' => $username,
        'password' => $password
    ];
    if (file_put_contents($CREDENTIALS_FILE, json_encode($creds, JSON_PRETTY_PRINT))) {
        sendJson(['success' => true, 'message' => 'Credentials updated successfully']);
    }
    sendJson(['error' => 'Failed to save credentials'], 500);
}

// 9. POST /api/upload
if ($method === 'POST' && $path === 'upload') {
    verifyAuth();
    
    if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        sendJson(['error' => 'No file was uploaded or upload error occurred'], 400);
    }
    
    $file = $_FILES['file'];
    $allowedExts = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    
    if (!in_array($ext, $allowedExts)) {
        sendJson(['error' => 'Only image files (.png, .jpg, .jpeg, .gif, .svg, .webp) are allowed!'], 400);
    }
    
    if ($file['size'] > 10 * 1024 * 1024) { // 10MB
        sendJson(['error' => 'File size exceeds 10MB limit'], 400);
    }
    
    $uniqueName = 'file-' . round(microtime(true) * 1000) . '-' . mt_rand(100000000, 999999999) . '.' . $ext;
    $targetPath = $UPLOADS_DIR . '/' . $uniqueName;
    
    if (move_uploaded_file($file['tmp_name'], $targetPath)) {
        // Auto-optimize uploaded images with GD if available
        if (extension_loaded('gd') && in_array($ext, ['jpg', 'jpeg', 'png', 'webp'])) {
            $img = null;
            if ($ext === 'jpg' || $ext === 'jpeg') $img = @imagecreatefromjpeg($targetPath);
            elseif ($ext === 'png') $img = @imagecreatefrompng($targetPath);
            elseif ($ext === 'webp') $img = @imagecreatefromwebp($targetPath);
            
            if ($img) {
                $w = imagesx($img);
                $h = imagesy($img);
                if ($w > 1920) {
                    $newW = 1920;
                    $newH = (int)($h * (1920 / $w));
                    $scaled = imagecreatetruecolor($newW, $newH);
                    if ($ext === 'png' || $ext === 'webp') {
                        imagealphablending($scaled, false);
                        imagesavealpha($scaled, true);
                    }
                    imagecopyresampled($scaled, $img, 0, 0, 0, 0, $newW, $newH, $w, $h);
                    imagedestroy($img);
                    $img = $scaled;
                }
                if ($ext === 'jpg' || $ext === 'jpeg') {
                    imagejpeg($img, $targetPath, 84);
                } elseif ($ext === 'png') {
                    imagealphablending($img, false);
                    imagesavealpha($img, true);
                    imagepng($img, $targetPath, 8);
                } elseif ($ext === 'webp') {
                    imagewebp($img, $targetPath, 84);
                }
                imagedestroy($img);
            }
        }
        sendJson(['success' => true, 'fileUrl' => '/uploads/' . $uniqueName]);
    } else {
        sendJson(['error' => 'Failed to save uploaded file'], 500);
    }
}

// 10. POST /api/track (Public pageview tracking)
if ($method === 'POST' && $path === 'track') {
    $input = getJsonInput();
    recordPageView($input['path'] ?? '/');
    sendJson(['success' => true]);
}

// 11. GET /api/analytics (Admin live statistics)
if ($method === 'GET' && $path === 'analytics') {
    verifyAuth();
    $analytics = [
        'totalViews' => 0,
        'dailyStats' => [],
        'devices' => ['desktop' => 0, 'mobile' => 0],
        'lastUpdated' => date('c')
    ];
    if (file_exists($ANALYTICS_FILE)) {
        $analytics = json_decode(file_get_contents($ANALYTICS_FILE), true) ?: $analytics;
    }

    $today = date('Y-m-d');
    $todayViews = $analytics['dailyStats'][$today]['views'] ?? 0;
    $todayVisitors = count($analytics['dailyStats'][$today]['visitors'] ?? []);

    // Count all distinct unique visitors across all tracked days
    $allVisitors = [];
    foreach (($analytics['dailyStats'] ?? []) as $day => $data) {
        foreach (($data['visitors'] ?? []) as $v) {
            $allVisitors[$v] = true;
        }
    }
    $totalUnique = count($allVisitors);

    // Build 7-day trend
    $dailyTrend = [];
    for ($i = 6; $i >= 0; $i--) {
        $d = date('Y-m-d', strtotime("-$i days"));
        $label = date('M j', strtotime($d));
        $views = $analytics['dailyStats'][$d]['views'] ?? 0;
        $visitors = count($analytics['dailyStats'][$d]['visitors'] ?? []);
        $dailyTrend[] = [
            'date' => $d,
            'label' => $label,
            'views' => $views,
            'visitors' => $visitors
        ];
    }

    sendJson([
        'totalViews' => $analytics['totalViews'] ?? 0,
        'totalVisitors' => $totalUnique,
        'todayViews' => $todayViews,
        'todayVisitors' => $todayVisitors,
        'devices' => $analytics['devices'] ?? ['desktop' => 0, 'mobile' => 0],
        'dailyTrend' => $dailyTrend,
        'lastUpdated' => $analytics['lastUpdated'] ?? date('c')
    ]);
}

// 404 for unhandled API routes
sendJson(['error' => 'Endpoint not found'], 404);
