<?php
declare(strict_types=1);
namespace PassBlinds;

final class DeliveryGuard
{
    public function __construct(private string $directory, private int $limit = 20)
    {
        if ($limit < 1 || $limit > 100) throw new \RuntimeException('Delivery limit invalid');
    }

    public function send(callable $deliver, int $now): void
    {
        $file = PrivateFiles::open($this->directory, 'delivery-limit.json');
        try {
            // Do not queue PHP workers while another SMTP transaction is running.
            if (!flock($file, LOCK_EX | LOCK_NB)) throw new \OverflowException('Delivery busy');
            $raw = stream_get_contents($file, 1025);
            if ($raw === false || strlen($raw) > 1024) throw new \RuntimeException('Delivery storage invalid');
            $state = $raw === '' ? ['start' => $now, 'count' => 0] : json_decode($raw, true, 4, JSON_THROW_ON_ERROR);
            if (!is_array($state) || !is_int($state['start'] ?? null) || !is_int($state['count'] ?? null) || $state['count'] < 0 || $state['count'] > 100) throw new \RuntimeException('Delivery storage invalid');
            if ($now - $state['start'] >= 60 || $state['start'] > $now) $state = ['start' => $now, 'count' => 0];
            if ($state['count'] >= $this->limit) throw new \OverflowException('Delivery quota reached');
            $state['count']++;
            $json = json_encode($state, JSON_THROW_ON_ERROR);
            rewind($file);
            if (!ftruncate($file, 0) || fwrite($file, $json) !== strlen($json) || !fflush($file)) throw new \RuntimeException('Delivery write failed');
            // Count failed attempts too, and keep the lock until the transport finishes.
            $deliver();
        } finally { fclose($file); }
    }
}
