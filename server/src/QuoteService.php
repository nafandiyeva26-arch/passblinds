<?php
declare(strict_types=1);
namespace PassBlinds;

final class QuoteService
{
    public const MAX_BODY_BYTES = 16384;
    public const TREATMENTS = [
        'Roller Shades', 'Zebra Shades', 'Lohas Shades', 'Triple Shades', 'Honeycomb Shades',
        'Wood Blinds', 'Roman Shades', 'Motorized Shades', 'Blackout Shades', 'Solar / Screen Shades',
    ];

    public static function validate(array $payload): array
    {
        $values = [];
        $limits = ['fullName' => 120, 'phone' => 24, 'email' => 254, 'zip' => 10, 'treatment' => 80, 'details' => 2000];
        foreach ($limits as $field => $limit) {
            $value = array_key_exists($field, $payload) ? $payload[$field] : '';
            if (!is_string($value)) throw new \InvalidArgumentException('Please provide valid form fields.');
            if (!mb_check_encoding($value, 'UTF-8')) throw new \InvalidArgumentException('Please provide valid form fields.');
            // Match JavaScript String.trim() without stripping embedded control characters.
            $value = preg_replace('/^[\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+|[\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+$/u', '', str_replace(["\r\n", "\r"], "\n", $value));
            $controlPattern = $field === 'details' ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u' : '/[\x00-\x1F\x7F]/u';
            if (!mb_check_encoding($value, 'UTF-8') || preg_match($controlPattern, $value) || mb_strlen($value, 'UTF-8') > $limit) {
                throw new \InvalidArgumentException('Please check the length and characters of your form fields.');
            }
            $values[$field] = $value;
        }
        if (mb_strlen($values['fullName'], 'UTF-8') < 2) throw new \InvalidArgumentException('Please provide your full name (2–120 characters).');
        if (!preg_match('/^[\d+()\- ]{7,24}$/D', $values['phone']) || preg_match_all('/\d/', $values['phone']) < 7) {
            throw new \InvalidArgumentException('Please provide a valid phone number (7–24 characters).');
        }
        $email = $values['email'];
        $emailPattern = '/^[A-Za-z0-9_%+\-]+(?:\.[A-Za-z0-9_%+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9\-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9\-]{0,61}[A-Za-z0-9])?)+$/D';
        if (!preg_match($emailPattern, $email) || strlen(explode('@', $email)[0]) > 64) throw new \InvalidArgumentException('Please provide a valid email address.');
        $values['email'] = strtolower($email);
        if (!preg_match('/^\d{5}(?:-\d{4})?$/D', $values['zip'])) throw new \InvalidArgumentException('Please provide a valid ZIP code.');
        if ($values['treatment'] !== '' && !in_array($values['treatment'], self::TREATMENTS, true)) throw new \InvalidArgumentException('Please select a valid window treatment.');
        return $values;
    }

    public static function message(array $values): array
    {
        $labels = ['fullName' => 'Full name', 'phone' => 'Phone', 'email' => 'Email', 'zip' => 'ZIP code', 'treatment' => 'Window treatment'];
        $html = '<h2>New PassBlinds quote request</h2>';
        $text = ['New PassBlinds quote request'];
        foreach ($labels as $field => $label) {
            $value = $values[$field] ?: 'Not specified';
            $html .= '<p><strong>' . $label . ':</strong> ' . htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</p>';
            $text[] = $label . ': ' . $value;
        }
        $details = $values['details'] ?: 'None provided';
        $html .= '<p><strong>Additional details:</strong></p><p>' . str_replace("\n", '<br />', htmlspecialchars($details, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')) . '</p>';
        $text[] = 'Additional details: ' . $details;
        return [
            'subject' => 'New PassBlinds quote request from ' . $values['fullName'],
            'html' => $html, 'text' => implode("\n", $text), 'replyTo' => $values['email'],
        ];
    }

    /** All dependencies are injected so tests cannot accidentally send email. */
    public static function handle(array $server, string $body, array $origins, callable $rateLimit, callable $deliver, callable $log, int $nowMs): array
    {
        $reply = static fn(int $status, string $error): array => [$status, ['error' => $error]];
        if (($server['REQUEST_METHOD'] ?? '') !== 'POST') return $reply(405, 'Method not allowed.');
        $origin = $server['HTTP_ORIGIN'] ?? '';
        if (($server['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site' || ($origin !== '' && !in_array($origin, $origins, true))) return $reply(403, 'Origin not allowed.');
        if (strtolower(trim(explode(';', $server['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') return $reply(415, 'Please submit JSON.');
        if (strlen($body) > self::MAX_BODY_BYTES || (int)($server['CONTENT_LENGTH'] ?? 0) > self::MAX_BODY_BYTES) return $reply(413, 'Request is too large.');
        // Forwarded headers are deliberately ignored. Only the server-provided peer address is used.
        $ip = $server['REMOTE_ADDR'] ?? '';
        if (!is_string($ip) || filter_var($ip, FILTER_VALIDATE_IP) === false) return $reply(503, 'Quote delivery is temporarily unavailable.');
        try {
            if (!$rateLimit($ip, intdiv($nowMs, 1000))) return $reply(429, 'Too many requests. Please try again shortly.');
        } catch (\Throwable) {
            $log('rate_limit_unavailable');
            return $reply(503, 'Quote delivery is temporarily unavailable.');
        }
        try {
            $payload = json_decode($body, false, 16, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $reply(400, 'Please submit valid JSON.');
        }
        if (!$payload instanceof \stdClass) return $reply(400, 'Please submit a JSON object.');
        $payload = (array)$payload;
        if ((array_key_exists('website', $payload) && !is_string($payload['website'])) || trim($payload['website'] ?? '') !== '') return $reply(400, 'Unable to process this request.');
        $startedAt = $payload['formStartedAt'] ?? null;
        if ((!is_int($startedAt) && !is_float($startedAt)) || !is_finite((float)$startedAt) || $startedAt <= 0 || $nowMs - $startedAt < 900) {
            return $reply(400, 'Please take a moment to review the form before submitting.');
        }
        try { $values = self::validate($payload); }
        catch (\InvalidArgumentException $error) { return $reply(422, $error->getMessage()); }
        try {
            $deliver(self::message($values));
            return [200, ['ok' => true]];
        } catch (\OverflowException) {
            return $reply(429, 'Too many requests. Please try again shortly.');
        } catch (\Throwable) {
            $log('smtp_delivery_failed');
            return $reply(502, 'We could not send your request right now. Please try again.');
        }
    }
}
