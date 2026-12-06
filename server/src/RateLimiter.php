<?php
declare(strict_types=1);
namespace PassBlinds;

final class RateLimiter
{
    public function __construct(private string $directory, private string $secret) {}

    public function allow(string $ip, int $now): bool
    {
        $handle = PrivateFiles::open($this->directory, 'rate-limit.json');
        if ($handle === false) throw new \RuntimeException('Rate limit storage unavailable');
        try {
            $deadline = hrtime(true) + 250_000_000;
            while (!flock($handle, LOCK_EX | LOCK_NB)) {
                if (hrtime(true) >= $deadline) throw new \RuntimeException('Rate limit lock unavailable');
                usleep(10000);
            }
            $raw = stream_get_contents($handle, 262145);
            if (fstat($handle)['size'] > 262144 || $raw === false || strlen($raw) > 262144) throw new \RuntimeException('Rate limit storage invalid');
            $entries = $raw === '' ? [] : json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
            if (!is_array($entries) || count($entries) > 1000) throw new \RuntimeException('Rate limit storage invalid');
            foreach ($entries as $key => $entry) {
                if (!preg_match('/^[a-f0-9]{64}$/D', (string)$key) || !is_array($entry) || !is_int($entry['start'] ?? null) || !is_int($entry['count'] ?? null) || $entry['count'] < 1 || $entry['count'] > 5) {
                    throw new \RuntimeException('Rate limit storage invalid');
                }
                if ($now - $entry['start'] >= 60 || $entry['start'] > $now) unset($entries[$key]);
            }
            $key = hash_hmac('sha256', $ip, $this->secret);
            $allowed = true;
            if (isset($entries[$key]) && $entries[$key]['count'] >= 5) $allowed = false;
            elseif (!isset($entries[$key]) && count($entries) >= 1000) $allowed = false;
            else {
                $entry = $entries[$key] ?? ['start' => $now, 'count' => 0];
                $entry['count']++;
                $entries[$key] = $entry;
            }
            $json = json_encode($entries, JSON_THROW_ON_ERROR);
            rewind($handle);
            if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) throw new \RuntimeException('Rate limit write failed');
            return $allowed;
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }
}
