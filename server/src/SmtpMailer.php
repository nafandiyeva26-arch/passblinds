<?php
declare(strict_types=1);
namespace PassBlinds;
use PHPMailer\PHPMailer\PHPMailer;

final class SmtpMailer
{
    public static function create(array $smtp, ?PHPMailer $mail = null): PHPMailer
    {
        if (!is_string($smtp['host'] ?? null) || !preg_match('/^[A-Za-z0-9.-]+$/D', $smtp['host']) || strlen($smtp['host']) > 253
            || !is_int($smtp['port'] ?? null) || $smtp['port'] < 1 || $smtp['port'] > 65535
            || !in_array($smtp['encryption'] ?? '', ['smtps', 'starttls'], true)
            || !is_string($smtp['username'] ?? null) || $smtp['username'] === '' || preg_match('/[\r\n\x00]/', $smtp['username'])
            || !is_string($smtp['password'] ?? null) || $smtp['password'] === '') {
            throw new \RuntimeException('SMTP configuration invalid');
        }
        $mail ??= new PHPMailer(true);
        $mail->isSMTP();
        $mail->Host = $smtp['host'];
        $mail->Port = $smtp['port'];
        $mail->SMTPAuth = true;
        $mail->Username = $smtp['username'];
        $mail->Password = $smtp['password'];
        $mail->SMTPSecure = $smtp['encryption'] === 'smtps' ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
        $mail->SMTPAutoTLS = true;
        $mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
        $mail->SMTPDebug = 0;
        $mail->Timeout = 8;
        $mail->getSMTPInstance()->Timelimit = 15;
        $mail->SMTPKeepAlive = false;
        $mail->CharSet = PHPMailer::CHARSET_UTF8;
        $mail->setFrom('info@passblinds.com', 'PassBlinds');
        $mail->Sender = 'info@passblinds.com';
        $mail->addAddress('info@passblinds.com');
        return $mail;
    }

    public static function deliver(PHPMailer $mail, array $message): void
    {
        $mail->clearReplyTos();
        $mail->addReplyTo($message['replyTo']);
        $mail->Subject = $message['subject'];
        $mail->isHTML(true);
        $mail->Body = $message['html'];
        $mail->AltBody = $message['text'];
        if (!$mail->send()) throw new \RuntimeException('SMTP delivery failed');
    }
}
