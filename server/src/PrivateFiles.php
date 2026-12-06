<?php
declare(strict_types=1);
namespace PassBlinds;

final class PrivateFiles
{
    public static function directory(string $path): void
    {
        clearstatcache(true, $path);
        $stat = @lstat($path);
        if ($stat === false || ($stat['mode'] & 0170000) !== 0040000 || ($stat['mode'] & 0077) !== 0) {
            throw new \RuntimeException('Private directory permissions invalid');
        }
    }

    public static function regular(string $path, bool $secret = false): array
    {
        clearstatcache(true, $path);
        $stat = @lstat($path);
        if ($stat === false || ($stat['mode'] & 0170000) !== 0100000 || $stat['nlink'] !== 1 || ($stat['mode'] & ($secret ? 0077 : 0022)) !== 0) {
            throw new \RuntimeException('Private file permissions invalid');
        }
        return $stat;
    }

    /** Open without truncation; verify the opened inode before any reads/writes. */
    public static function open(string $directory, string $name)
    {
        if (!in_array($name, ['rate-limit.json', 'quote.log', 'delivery-limit.json'], true)) throw new \RuntimeException('Runtime filename invalid');
        self::directory($directory);
        $path = $directory . '/' . $name;
        clearstatcache(true, $path);
        $exists = @lstat($path) !== false;
        $before = $exists ? self::regular($path, true) : null;
        $mask = umask(0077);
        try { $handle = @fopen($path, $exists ? 'r+b' : 'x+b'); }
        finally { umask($mask); }
        if ($handle === false && !$exists) {
            // Another worker may have won exclusive creation; validate before reopening.
            $before = self::regular($path, true);
            $handle = @fopen($path, 'r+b');
        }
        if ($handle === false) throw new \RuntimeException('Runtime file unavailable');
        try {
            $opened = fstat($handle);
            $after = self::regular($path, true);
            if ($opened === false || $opened['ino'] !== $after['ino'] || $opened['dev'] !== $after['dev']
                || ($before !== null && ($before['ino'] !== $opened['ino'] || $before['dev'] !== $opened['dev']))) {
                throw new \RuntimeException('Runtime file changed');
            }
            return $handle;
        } catch (\Throwable $error) { fclose($handle); throw $error; }
    }
}
