<?php
declare(strict_types=1);

ini_set('display_errors', '0');
umask(0077);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Allow: POST');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed.']);
    return;
}

$status = 503;
$body = ['error' => 'Quote delivery is not configured. No request was sent.'];
$logger = null;
try {
    // No default path: deployment must explicitly identify the private directory.
    $configured = getenv('PASSBLINDS_PRIVATE_DIR');
    $private = is_string($configured) && str_starts_with($configured, DIRECTORY_SEPARATOR) ? realpath($configured) : false;
    $documentRootValue = $_SERVER['DOCUMENT_ROOT'] ?? '';
    $documentRoot = is_string($documentRootValue) && $documentRootValue !== '' ? realpath($documentRootValue) : false;
    $publicRoot = realpath(dirname(__DIR__));
    $within = static fn(string $path, string $root): bool => $path === $root || str_starts_with($path, rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR);
    if ($private === false || $documentRoot === false || $publicRoot === false || $within($private, $documentRoot) || $within($private, $publicRoot)) {
        throw new RuntimeException('Private directory invalid');
    }
    $privateStat = lstat($private);
    if ($privateStat === false || ($privateStat['mode'] & 0077) !== 0) throw new RuntimeException('Private directory permissions invalid');
    // Resolve each path independently to reject public-facing symlink targets too.
    foreach (['vendor/autoload.php', 'src/QuoteService.php', 'src/RateLimiter.php', 'src/SmtpMailer.php', 'src/PrivateFiles.php', 'src/DeliveryGuard.php', 'mail-config.php'] as $relative) {
        $path = realpath($private . '/' . $relative);
        if (is_link($private . '/' . $relative) || $path === false || !$within($path, $private) || $within($path, $documentRoot) || $within($path, $publicRoot)) throw new RuntimeException('Private file invalid');
        $stat = lstat($path);
        if ($stat === false || ($stat['mode'] & 0170000) !== 0100000 || $stat['nlink'] !== 1 || ($stat['mode'] & ($relative === 'mail-config.php' ? 0077 : 0022)) !== 0) throw new RuntimeException('Private file permissions invalid');
    }
    require_once $private . '/src/PrivateFiles.php';
    \PassBlinds\PrivateFiles::directory($private);
    require $private . '/vendor/autoload.php';
    \PassBlinds\PrivateFiles::regular($private . '/mail-config.php', true);
    $config = require $private . '/mail-config.php';
    if (!is_array($config) || !is_array($config['smtp'] ?? null) || !is_array($config['allowed_origins'] ?? null) || $config['allowed_origins'] === []
        || !is_string($config['rate_limit_secret'] ?? null) || strlen($config['rate_limit_secret']) < 32) throw new RuntimeException('Private configuration invalid');
    foreach ($config['allowed_origins'] as $origin) {
        if (!is_string($origin) || !preg_match('~^https?://[A-Za-z0-9.-]+(?::[0-9]{1,5})?$~D', $origin)) throw new RuntimeException('Origin configuration invalid');
    }
    $runtimePath = $private . '/runtime';
    if (!is_dir($runtimePath) && !mkdir($runtimePath, 0700, true) && !is_dir($runtimePath)) throw new RuntimeException('Runtime unavailable');
    $runtime = realpath($runtimePath);
    if ($runtime === false || !$within($runtime, $private) || $within($runtime, $documentRoot) || $within($runtime, $publicRoot) || !is_writable($runtime)) throw new RuntimeException('Runtime invalid');
    \PassBlinds\PrivateFiles::directory($runtimePath);
    foreach (['rate-limit.json', 'quote.log', 'delivery-limit.json'] as $file) {
        if (is_link($runtime . '/' . $file)) throw new RuntimeException('Runtime symlink invalid');
    }
    $logger = static function (string $category) use ($runtime): void {
        // Fixed categories only: never record SMTP exceptions, headers, payloads, IPs or credentials.
        if (!in_array($category, ['rate_limit_unavailable', 'smtp_delivery_failed', 'configuration_failed'], true)) return;
        try { $file = \PassBlinds\PrivateFiles::open($runtime, 'quote.log'); }
        catch (Throwable) { return; }
        try {
            if (!flock($file, LOCK_EX | LOCK_NB)) return;
            $size = fstat($file)['size'] ?? 0;
            if ($size > 1048576) ftruncate($file, 0);
            fseek($file, 0, SEEK_END);
            fwrite($file, gmdate('c') . ' ' . $category . "\n");
        } finally { fclose($file); }
    };
    $mail = \PassBlinds\SmtpMailer::create($config['smtp']);
    $guard = new \PassBlinds\DeliveryGuard($runtime, $config['max_deliveries_per_minute'] ?? 20);
    $input = fopen('php://input', 'rb');
    if ($input === false) throw new RuntimeException('Input unavailable');
    try { $raw = stream_get_contents($input, \PassBlinds\QuoteService::MAX_BODY_BYTES + 1); }
    finally { fclose($input); }
    if ($raw === false) throw new RuntimeException('Input unavailable');
    $limiter = new \PassBlinds\RateLimiter($runtime, $config['rate_limit_secret']);
    [$status, $body] = \PassBlinds\QuoteService::handle(
        $_SERVER, $raw, $config['allowed_origins'], $limiter->allow(...),
        static fn(array $message) => $guard->send(static fn() => \PassBlinds\SmtpMailer::deliver($mail, $message), time()),
        $logger, (int)floor(microtime(true) * 1000)
    );
} catch (Throwable) {
    if ($logger !== null) $logger('configuration_failed');
}
if ($status === 429) header('Retry-After: 60');
http_response_code($status);
echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
