<?php
declare(strict_types=1);
require dirname(__DIR__) . '/server/vendor/autoload.php';
use PassBlinds\QuoteService;
use PassBlinds\RateLimiter;
use PassBlinds\SmtpMailer;
use PassBlinds\PrivateFiles;
use PassBlinds\DeliveryGuard;
use PHPMailer\PHPMailer\PHPMailer;

// Treat warnings/deprecations as failures; no SMTP transport is ever contacted.
set_error_handler(static function (int $severity, string $message): bool {
    if (!(error_reporting() & $severity)) return true;
    throw new ErrorException($message, 0, $severity);
});
umask(0077);
$root = __DIR__ . '/.runtime/' . bin2hex(random_bytes(6));
mkdir($root, 0700, true);
$tests = 0;
function check(bool $condition, string $name): void {
    global $tests;
    if (!$condition) throw new RuntimeException('FAIL: ' . $name);
    $tests++;
    echo 'PASS: ' . $name . "\n";
}
function rejects(callable $fn): bool {
    try { $fn(); return false; } catch (Throwable) { return true; }
}
try {
    $fixtures = json_decode(file_get_contents(__DIR__ . '/quote-cases.json'), true, 16, JSON_THROW_ON_ERROR);
    $base = $fixtures['base'];
    foreach ($fixtures['cases'] as $fixture) {
        check(!rejects(fn() => QuoteService::validate(array_replace($base, $fixture['patch']))) === $fixture['valid'], 'validation parity: ' . $fixture['name']);
    }
    foreach (['fullName' => 120, 'phone' => 24, 'email' => 254, 'zip' => 10, 'treatment' => 80, 'details' => 2000] as $field => $limit) {
        check(rejects(fn() => QuoteService::validate(array_replace($base, [$field => str_repeat('x', $limit + 1)]))), 'oversized ' . $field);
    }
    check(rejects(fn() => QuoteService::validate(array_replace($base, ['fullName' => ['bad']]))), 'non-string field');
    check(rejects(fn() => QuoteService::validate(array_replace($base, ['fullName' => "\xC3\x28"]))), 'invalid UTF-8');
    check(!rejects(fn() => QuoteService::validate(array_replace($base, ['fullName' => str_repeat('李', 120)]))), 'Unicode name boundary');
    $server = ['REQUEST_METHOD' => 'POST', 'CONTENT_TYPE' => 'application/json; charset=utf-8', 'REMOTE_ADDR' => '192.0.2.10', 'HTTP_ORIGIN' => 'https://passblinds.com'];
    $payload = $base + ['website' => '', 'formStartedAt' => 1000];
    $sent = []; $logs = []; $ips = [];
    $deliver = static function (array $message) use (&$sent): void { $sent[] = $message; };
    $log = static function (string $category) use (&$logs): void { $logs[] = $category; };
    $rate = static function (string $ip) use (&$ips): bool { $ips[] = $ip; return true; };
    $handle = static fn(array $s, string $raw, ?callable $limiter = null, ?callable $sender = null): array => QuoteService::handle($s, $raw, ['https://passblinds.com'], $limiter ?? $rate, $sender ?? $deliver, $log, 2000);
    $raw = json_encode($payload, JSON_THROW_ON_ERROR);
    check($handle($server, $raw) === [200, ['ok' => true]] && count($sent) === 1, 'successful mocked delivery');
    check($sent[0]['replyTo'] === $base['email'] && str_contains($sent[0]['text'], 'Additional details: Two bedrooms'), 'email fields and reply-to preserved');
    $injected = QuoteService::message(QuoteService::validate(array_replace($base, ['fullName' => '<b>Jane & Doe</b>', 'details' => "<script>alert('x')</script>\nNext room"])));
    check(!str_contains($injected['html'], '<script>') && str_contains($injected['html'], '&lt;script&gt;') && str_contains($injected['html'], '<br />'), 'safe HTML escaping and newlines');
    foreach ([
        ['GET', 405], ['PUT', 405], ['OPTIONS', 405],
    ] as [$method, $status]) check($handle(array_replace($server, ['REQUEST_METHOD' => $method]), $raw)[0] === $status, $method . ' rejected');
    check($handle(array_replace($server, ['HTTP_ORIGIN' => 'https://evil.example']), $raw)[0] === 403, 'foreign origin rejected');
    check($handle(array_replace($server, ['CONTENT_TYPE' => 'text/plain']), $raw)[0] === 415, 'content type enforced');
    check($handle($server, str_repeat('x', QuoteService::MAX_BODY_BYTES + 1))[0] === 413, 'body size capped');
    check($handle(array_replace($server, ['CONTENT_LENGTH' => '999999']), $raw)[0] === 413, 'declared size capped');
    foreach (['{', 'null', '[]', 'true', '"text"', '{"details":"\uD800"}'] as $invalid) check($handle($server, $invalid)[0] === 400, 'bad JSON rejected: ' . $invalid);
    check($handle($server, json_encode(array_replace($payload, ['website' => 'spam'])))[0] === 400, 'honeypot enforced');
    check($handle($server, json_encode(array_replace($payload, ['website' => []])))[0] === 400, 'honeypot type enforced');
    foreach ([1999, 3000, 0, '1000', null] as $time) check($handle($server, json_encode(array_replace($payload, ['formStartedAt' => $time])))[0] === 400, 'invalid/fast timestamp rejected');
    check($handle($server, json_encode(array_replace($payload, ['fullName' => 'J'])))[0] === 422, 'validation status 422');
    check($handle($server, $raw, static fn() => false)[0] === 429, 'rate limit status');
    check($handle($server, $raw, static fn() => throw new RuntimeException('private disk info'))[0] === 503, 'storage failure closed');
    $failure = $handle($server, $raw, null, static fn() => throw new RuntimeException('secret-password and customer data'));
    check($failure[0] === 502 && !str_contains(json_encode($failure), 'secret-password') && end($logs) === 'smtp_delivery_failed', 'delivery failure sanitized');
    $handle(array_replace($server, ['HTTP_X_FORWARDED_FOR' => '198.51.100.20']), $raw);
    check(end($ips) === '192.0.2.10', 'spoofed forwarded IP ignored');
    check($handle(array_replace($server, ['REMOTE_ADDR' => 'invalid']), $raw)[0] === 503, 'invalid peer IP fails closed');
    $before = count($sent);
    $handle($server, '{}'); $handle($server, 'null');
    check(count($sent) === $before, 'rejected payloads never delivered');

    $limit = new RateLimiter($root, str_repeat('a', 32));
    for ($i = 0; $i < 5; $i++) check($limit->allow('192.0.2.1', 100), 'rate slot ' . ($i + 1));
    check(!$limit->allow('192.0.2.1', 100), 'sixth request blocked');
    check($limit->allow('192.0.2.2', 100), 'independent peer limit');
    check($limit->allow('192.0.2.1', 160), 'expiry restores access');
    check(!str_contains(file_get_contents($root . '/rate-limit.json'), '192.0.2'), 'IP not stored in plaintext');
    $lock = fopen($root . '/rate-limit.json', 'c+'); flock($lock, LOCK_EX);
    check(rejects(fn() => $limit->allow('192.0.2.1', 160)), 'lock contention times out');
    fclose($lock);
    $full = [];
    for ($i = 0; $i < 1000; $i++) $full[hash('sha256', (string)$i)] = ['start' => 200, 'count' => 1];
    file_put_contents($root . '/rate-limit.json', json_encode($full));
    check(!$limit->allow('192.0.2.99', 200), 'entry capacity fails closed');
    check(count(json_decode(file_get_contents($root . '/rate-limit.json'), true)) === 1000, 'entry count remains bounded');
    check($limit->allow('192.0.2.99', 260), 'expired capacity reclaimed');
    file_put_contents($root . '/rate-limit.json', '{broken');
    check(rejects(fn() => $limit->allow('192.0.2.1', 300)), 'corrupt storage fails closed');
    file_put_contents($root . '/rate-limit.json', str_repeat('x', 262145));
    check(rejects(fn() => $limit->allow('192.0.2.1', 300)), 'storage byte bound enforced');

    $smtp = ['host' => 'smtp.example.invalid', 'port' => 465, 'encryption' => 'smtps', 'username' => 'info@passblinds.com', 'password' => 'test-only-not-real'];
    $mock = new class(true) extends PHPMailer {
        public int $calls = 0;
        public function send() { $this->calls++; return $this->preSend(); }
    };
    $mail = SmtpMailer::create($smtp, $mock);
    SmtpMailer::deliver($mail, $sent[0]);
    check($mock->calls === 1 && $mail->From === 'info@passblinds.com' && $mail->getToAddresses()[0][0] === 'info@passblinds.com', 'fixed SMTP sender and recipient using mocked delivery');
    check($mail->getReplyToAddresses()[0][0] === $base['email'], 'validated Reply-To');
    check($mail->SMTPAuth && $mail->SMTPSecure === 'ssl' && $mail->SMTPDebug === 0 && $mail->Timeout === 8 && $mail->getSMTPInstance()->Timelimit === 15, 'authentication TLS debug and timeouts');
    check($mail->SMTPOptions['ssl']['verify_peer'] && !$mail->SMTPOptions['ssl']['allow_self_signed'], 'TLS verification required');
    check(str_contains($mail->getSentMIMEMessage(), 'multipart/alternative'), 'HTML and plain text MIME generated without transport');
    check(SmtpMailer::create(array_replace($smtp, ['port' => 587, 'encryption' => 'starttls']))->SMTPSecure === 'tls', 'STARTTLS configurable');
    foreach (['host' => "smtp.example.invalid\n", 'password' => '', 'encryption' => 'none', 'port' => 0] as $key => $value) {
        check(rejects(fn() => SmtpMailer::create(array_replace($smtp, [$key => $value]))), 'reject invalid SMTP ' . $key);
    }
    if (!function_exists('proc_open')) throw new RuntimeException('CLI tests require proc_open for endpoint isolation.');
    $endpoint = static function (array $server, string $private): array {
        $process = proc_open([PHP_BINARY, __DIR__ . '/quote-endpoint-harness.php'], [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes);
        if (!is_resource($process)) throw new RuntimeException('Endpoint subprocess unavailable');
        fwrite($pipes[0], json_encode(['server' => $server, 'private' => $private])); fclose($pipes[0]);
        $output = stream_get_contents($pipes[1]); fclose($pipes[1]);
        $stderr = stream_get_contents($pipes[2]); fclose($pipes[2]);
        if (proc_close($process) !== 0 || $stderr !== '') throw new RuntimeException('Endpoint subprocess failed');
        return json_decode($output, true, 16, JSON_THROW_ON_ERROR);
    };
    $endpointServer = $server + ['DOCUMENT_ROOT' => dirname(__DIR__) . '/public'];
    check($endpoint(array_replace($endpointServer, ['REQUEST_METHOD' => 'GET']), '')['status'] === 405, 'public endpoint rejects GET without bootstrapping');
    $unconfigured = $endpoint($endpointServer, '');
    check($unconfigured['status'] === 503 && !isset($unconfigured['body']['ok']), 'public endpoint fails closed without private configuration');
    check($endpoint($endpointServer, dirname(__DIR__) . '/public')['status'] === 503, 'public endpoint rejects private directory inside document root');
    check($endpoint(array_replace($endpointServer, ['DOCUMENT_ROOT' => '']), dirname(__DIR__) . '/server')['status'] === 503, 'missing document root fails closed');
    check($endpoint(array_replace($endpointServer, ['DOCUMENT_ROOT' => '/']), dirname(__DIR__) . '/server')['status'] === 503, 'filesystem document root rejects all private paths');
    $linked = $root . '/public-link';
    symlink(dirname(__DIR__) . '/public', $linked);
    check($endpoint($endpointServer, $linked)['status'] === 503, 'public-facing symlink rejected');
    unlink($linked);
    $testPrivate = $root . '/private';
    mkdir($testPrivate . '/vendor', 0700, true);
    mkdir($testPrivate . '/src', 0700, true);
    foreach (['QuoteService.php', 'RateLimiter.php', 'SmtpMailer.php', 'PrivateFiles.php', 'DeliveryGuard.php'] as $name) copy(dirname(__DIR__) . '/server/src/' . $name, $testPrivate . '/src/' . $name);
    file_put_contents($testPrivate . '/vendor/autoload.php', '<?php require ' . var_export(dirname(__DIR__) . '/server/vendor/autoload.php', true) . ';');
    $testConfig = ['smtp' => $smtp, 'allowed_origins' => ['https://passblinds.com'], 'rate_limit_secret' => str_repeat('b', 32)];
    $writeConfig = static function (array $config) use ($testPrivate): void {
        file_put_contents($testPrivate . '/mail-config.php', '<?php return ' . var_export($config, true) . ';');
    };
    $writeConfig($testConfig);
    check($endpoint($endpointServer, $testPrivate)['status'] === 400, 'valid private bootstrap reaches request parsing without connecting to SMTP');
    check(is_file($testPrivate . '/runtime/rate-limit.json'), 'runtime created only in private directory');
    $writeConfig(array_replace($testConfig, ['smtp' => array_replace($smtp, ['password' => ''])]));
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'invalid SMTP configuration fails closed');
    $logContents = file_get_contents($testPrivate . '/runtime/quote.log');
    check(str_contains($logContents, 'configuration_failed') && !str_contains($logContents, 'test-only') && !str_contains($logContents, $base['email']), 'private configuration logging sanitized');
    unlink($testPrivate . '/runtime/rate-limit.json');
    symlink(dirname(__DIR__) . '/public', $testPrivate . '/runtime/rate-limit.json');
    $writeConfig($testConfig);
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'public runtime-file symlink rejected');
    unlink($testPrivate . '/runtime/rate-limit.json');
    chmod($testPrivate . '/mail-config.php', 0644);
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'readable-by-others SMTP configuration rejected');
    chmod($testPrivate . '/mail-config.php', 0600);
    chmod($testPrivate, 0755);
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'non-private backend directory rejected');
    chmod($testPrivate, 0700);
    chmod($testPrivate . '/vendor/autoload.php', 0666);
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'writable-by-others autoloader rejected before execution');
    chmod($testPrivate . '/vendor/autoload.php', 0600);
    chmod($testPrivate . '/runtime', 0755);
    check($endpoint($endpointServer, $testPrivate)['status'] === 503, 'non-private runtime directory rejected');
    chmod($testPrivate . '/runtime', 0700);
    $protected = $root . '/protected'; file_put_contents($protected, 'unchanged-private-canary');
    unlink($root . '/rate-limit.json');
    symlink($protected, $root . '/rate-limit.json');
    check(rejects(fn() => $limit->allow('192.0.2.1', 400)), 'late runtime symlink rejected at point of use');
    check(file_get_contents($protected) === 'unchanged-private-canary', 'symlink target never modified');
    unlink($root . '/rate-limit.json');
    link($protected, $root . '/rate-limit.json');
    check(rejects(fn() => $limit->allow('192.0.2.1', 400)), 'runtime hard link rejected');
    unlink($root . '/rate-limit.json');
    file_put_contents($root . '/rate-limit.json', '{}'); chmod($root . '/rate-limit.json', 0666);
    check(rejects(fn() => $limit->allow('192.0.2.1', 400)), 'unsafe runtime file permissions rejected');
    chmod($root . '/rate-limit.json', 0600);
    check(rejects(fn() => PrivateFiles::open($root, '../protected')), 'runtime path traversal rejected');
    $deliveryDir = $root . '/delivery'; mkdir($deliveryDir, 0700);
    $guard = new DeliveryGuard($deliveryDir, 2);
    $delivered = 0;
    $guard->send(static function () use ($guard, &$delivered): void {
        $delivered++;
        check(rejects(fn() => $guard->send(static function (): void {}, 500)), 'concurrent SMTP work rejected while lock held');
    }, 500);
    check(rejects(fn() => $guard->send(static fn() => throw new RuntimeException('mock transport failure'), 500)), 'failed SMTP attempt releases lock');
    check(rejects(fn() => $guard->send(static function () use (&$delivered): void { $delivered++; }, 500)) && $delivered === 1, 'global attempt cap includes failed attempts');
    $guard->send(static function () use (&$delivered): void { $delivered++; }, 560);
    check($delivered === 2, 'global SMTP quota expires');
    check(rejects(fn() => new DeliveryGuard($deliveryDir, 0)), 'invalid global cap rejected');
    file_put_contents($deliveryDir . '/delivery-limit.json', str_repeat('x', 1025));
    check(rejects(fn() => $guard->send(static function (): void {}, 600)), 'global SMTP storage bounded');
    check($handle($server, $raw, null, static fn() => throw new OverflowException('busy'))[0] === 429, 'SMTP concurrency/quota response is retryable without success');
    check($handle(array_replace($server, ['HTTP_ORIGIN' => '', 'HTTP_SEC_FETCH_SITE' => 'cross-site']), $raw)[0] === 403, 'cross-site fetch denied even without Origin');
    check($handle(array_replace($server, ['HTTP_ORIGIN' => 'null']), $raw)[0] === 403, 'opaque origin denied');
    check($handle(array_replace($server, ['CONTENT_TYPE' => 'application/jsonp']), $raw)[0] === 415, 'JSON-like media type denied');
    check($handle(array_replace($server, ['CONTENT_TYPE' => 'text/plain; application/json']), $raw)[0] === 415, 'misleading media type denied');
    check($handle($server, json_encode(array_replace($payload, ['email' => "jane@example.com\r\nBcc: other@example.com"])))[0] === 422, 'Reply-To header injection denied');
    $falseMail = new class(true) extends PHPMailer { public function send() { return false; } };
    SmtpMailer::create($smtp, $falseMail);
    check(rejects(fn() => SmtpMailer::deliver($falseMail, $sent[0])), 'false transport result never reports success');

    // Real separate processes exercise the shared file lock, not just a mock.
    file_put_contents($root . '/rate-limit.json', '{}');
    $workers = [];
    for ($i = 0; $i < 10; $i++) {
        $process = proc_open([PHP_BINARY, __DIR__ . '/quote-endpoint-harness.php'], [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes);
        if (!is_resource($process)) throw new RuntimeException('Rate worker unavailable');
        fwrite($pipes[0], json_encode(['mode' => 'rate', 'directory' => $root])); fclose($pipes[0]);
        $workers[] = [$process, $pipes];
    }
    $allowed = 0;
    foreach ($workers as [$process, $pipes]) {
        $output = stream_get_contents($pipes[1]); fclose($pipes[1]);
        $errors = stream_get_contents($pipes[2]); fclose($pipes[2]);
        check(proc_close($process) === 0 && $errors === '', 'parallel rate worker completed safely');
        $allowed += json_decode($output, true, 4, JSON_THROW_ON_ERROR)['allowed'] ? 1 : 0;
    }
    check($allowed === 5, 'ten parallel requests admit exactly five without lost updates');
    echo "Backend: $tests checks passed. No email sent.\n";
} finally {
    $remove = static function (string $path) use (&$remove): void {
        if (is_dir($path) && !is_link($path)) {
            foreach (glob($path . '/*') as $child) $remove($child);
            rmdir($path);
        } else unlink($path);
    };
    $remove($root);
    restore_error_handler();
}
