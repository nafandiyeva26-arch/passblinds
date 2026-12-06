<?php
declare(strict_types=1);
// Used only inside the network-isolated test container; loopback destinations only.
$input = json_decode(stream_get_contents(STDIN), true, 16, JSON_THROW_ON_ERROR);
$headers = isset($input['headers']['Host']) ? [] : ['Host: passblinds.com'];
foreach ($input['headers'] as $name => $value) $headers[] = $name . ': ' . $value;
$context = stream_context_create([
    'http' => ['method' => $input['method'], 'header' => implode("\r\n", $headers),
        'content' => $input['body'], 'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 5],
    // Only the ephemeral loopback test certificate is self-signed.
    'ssl' => ['verify_peer' => false, 'verify_peer_name' => false],
]);
$url = ($input['secure'] ? 'https://127.0.0.1:18443' : 'http://127.0.0.1:18085') . $input['path'];
$body = @file_get_contents($url, false, $context);
if ($body === false) { fwrite(STDERR, "Loopback HTTP request failed\n"); exit(1); }
$responseHeaders = function_exists('http_get_last_response_headers') ? http_get_last_response_headers() : ($http_response_header ?? []);
preg_match('~^HTTP/\S+ (\d+)~', $responseHeaders[0], $match);
$parsed = [];
foreach (array_slice($responseHeaders, 1) as $line) {
    if (!str_contains($line, ':')) continue;
    [$name, $value] = explode(':', $line, 2);
    $key = strtolower(trim($name));
    $parsed[$key] = isset($parsed[$key]) ? $parsed[$key] . ', ' . trim($value) : trim($value);
}
echo json_encode(['status' => (int)$match[1], 'headers' => $parsed, 'body' => base64_encode($body)], JSON_THROW_ON_ERROR);
