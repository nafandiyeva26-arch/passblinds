<?php
declare(strict_types=1);
// CLI-only subprocess harness. Uses isolated test configuration; no mail transport is invoked.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$args = json_decode(stream_get_contents(STDIN), true, 16, JSON_THROW_ON_ERROR);
if (($args['mode'] ?? '') === 'rate') {
    require dirname(__DIR__) . '/server/vendor/autoload.php';
    umask(0077);
    $limiter = new \PassBlinds\RateLimiter($args['directory'], str_repeat('a', 32));
    echo json_encode(['allowed' => $limiter->allow('192.0.2.1', 700)]);
    exit;
}
$_SERVER = $args['server'];
putenv('PASSBLINDS_PRIVATE_DIR=' . ($args['private'] ?? ''));
ob_start();
require dirname(__DIR__) . '/public/api/quote.php';
$output = ob_get_clean();
echo json_encode(['status' => http_response_code(), 'body' => json_decode($output, true)]);
