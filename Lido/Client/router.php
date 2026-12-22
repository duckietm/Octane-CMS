<?php
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
// The PHP development server can serve public figure definitions on the Nitro
// origin even when the CMS has been started on a different local port.
if ($path === '/hitty/figuredata.json' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    $cms = dirname(__DIR__).'/habboworld.be';
    require_once $cms.'/app/src/Database.php';
    require_once $cms.'/world/engine/Equipment.php';
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    try {
        echo json_encode((new Equipment((new Database())->getConnection()))->figureData(), JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        error_log('Hitty figure data: '.$error->getMessage());
        http_response_code(503);
        echo '{}';
    }
    exit;
}
$root = realpath(__DIR__);
$file = realpath($root . DIRECTORY_SEPARATOR . ltrim(str_replace('/', DIRECTORY_SEPARATOR, $path), DIRECTORY_SEPARATOR));

if ($file !== false && is_dir($file) && is_file($file . DIRECTORY_SEPARATOR . 'index.html')) {
    $file = $file . DIRECTORY_SEPARATOR . 'index.html';
}

if ($file === false || (!str_starts_with($file, $root . DIRECTORY_SEPARATOR) && $file !== $root) || !is_file($file)) {
    http_response_code(404);
    exit('Not found');
}

$extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
$mime = mime_content_type($file) ?: 'application/octet-stream';
$overrides = [
    'html' => 'text/html; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'svg' => 'image/svg+xml',
    'map' => 'application/json',
];

$content = null;
$isDynamicConfig = $extension === 'json'
    && in_array(basename($file), ['renderer-config.json', 'ui-config.json'], true);
$isNitroShell = $extension === 'html' && basename($file) === 'index.html';

if ($isDynamicConfig || $isNitroShell) {
    $hostHeader = trim($_SERVER['HTTP_HOST'] ?? '127.0.0.1:8081');
    if (preg_match('/^(?:\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9.-]+)(?::\d{1,5})?$/D', $hostHeader) !== 1) {
        $hostHeader = '127.0.0.1:8081';
    }

    if (str_starts_with($hostHeader, '[')) {
        $hostname = substr($hostHeader, 0, strpos($hostHeader, ']') + 1);
    } else {
        $hostname = preg_replace('/:\d+$/', '', $hostHeader) ?: '127.0.0.1';
    }

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $socketScheme = $scheme === 'https' ? 'wss' : 'ws';
    $siteUrl = trim((string)getenv('HITTY_SITE_URL')) ?: "$scheme://$hostname:8080";
    $nitroUrl = trim((string)getenv('HITTY_NITRO_URL')) ?: "$scheme://$hostname:8081";
    $cdmUrl = trim((string)getenv('HITTY_CDM_URL')) ?: "$scheme://$hostname:8082";
    $socketUrl = trim((string)getenv('HITTY_SOCKET_URL')) ?: "$socketScheme://$hostname:2096";

    $content = file_get_contents($file);
    if (basename($file) === 'renderer-config.json' && PHP_SAPI === 'cli-server') {
        $content = str_replace('http://127.0.0.1:8080/world-equipment-api.php?action=figuredata', '/hitty/figuredata.json', $content);
    }
    $content = str_replace(
        [
            'http://127.0.0.1:8080',
            'http://127.0.0.1:8081',
            'http://127.0.0.1:8082',
            'ws://127.0.0.1:2096',
        ],
        [
            rtrim($siteUrl, '/'),
            rtrim($nitroUrl, '/'),
            rtrim($cdmUrl, '/'),
            rtrim($socketUrl, '/'),
        ],
        $content
    );
}

header(preg_match('~[.][a-f0-9]{8,}[.]js$~i', $file)
    ? 'Cache-Control: public, max-age=86400, immutable'
    : 'Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Content-Type: ' . ($overrides[$extension] ?? $mime));
header('Content-Length: ' . ($content !== null ? strlen($content) : filesize($file)));

if ($content !== null) {
    echo $content;
} else {
    readfile($file);
}
exit;
