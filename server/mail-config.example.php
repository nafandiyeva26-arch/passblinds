<?php
declare(strict_types=1);

// Copy to mail-config.php ONLY in the private server directory, never public_html.
return [
    'smtp' => [
        'host' => '', // Use the SMTP host verified in your own Hostinger mailbox settings.
        'port' => 465, // Verify: 465 with smtps, or 587 with starttls.
        'encryption' => 'smtps',
        'username' => 'info@passblinds.com',
        'password' => '',
    ],
    'max_deliveries_per_minute' => 20, // Global SMTP-attempt cap, 1–100. One send at a time.
    'allowed_origins' => ['https://passblinds.com', 'https://www.passblinds.com'],
    // Generate locally with: php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'
    'rate_limit_secret' => '', // At least 32 random characters; not an SMTP password.
];
