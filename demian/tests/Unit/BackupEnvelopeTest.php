<?php
declare(strict_types=1);
namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

require_once __DIR__.'/../../tools/architecture/backup_envelope.php';

final class BackupEnvelopeTest extends TestCase
{
    public function test_authenticated_envelope_and_independent_receipt(): void
    {
        $key=str_repeat('a',64);$receiptKey=str_repeat('b',64);$sha=str_repeat('c',40);$evidence=str_repeat('d',64);
        $plain="fixture SQL\x00\xff";$blob=\BackupEnvelope::seal($plain,$key,$sha);
        self::assertNotSame($blob,\BackupEnvelope::seal($plain,$key,$sha));
        self::assertSame($plain,\BackupEnvelope::open($blob,$key,$sha));
        $r=\BackupEnvelope::receipt($blob,$receiptKey,$sha,$evidence);
        \BackupEnvelope::verifyReceipt($r,$blob,$receiptKey,$sha,$evidence);
        $tampered=$blob;$tampered[strlen($blob)-1]=chr(ord($blob[strlen($blob)-1])^1);
        $denied=[
            fn()=>\BackupEnvelope::open($tampered,$key,$sha),
            fn()=>\BackupEnvelope::open(substr($blob,0,-1),$key,$sha),
            fn()=>\BackupEnvelope::open($blob,str_repeat('e',64),$sha),
            fn()=>\BackupEnvelope::open($blob,$key,str_repeat('e',40)),
            fn()=>\BackupEnvelope::verifyReceipt($r,$tampered,$receiptKey,$sha,$evidence),
            fn()=>\BackupEnvelope::verifyReceipt($r,$blob,$receiptKey,$sha,str_repeat('e',64)),
            fn()=>\BackupEnvelope::verifyReceipt($r,$blob,$key,$sha,$evidence),
            fn()=>\BackupEnvelope::verifyReceipt(array_replace($r,['archive_bytes'=>1]),$blob,$receiptKey,$sha,$evidence),
            fn()=>\BackupEnvelope::seal('',$key,$sha),
        ];
        foreach ($denied as $f) {
            try {$f();self::fail('Invalid backup accepted.');}
            catch (\DomainException $e) {self::assertNotSame('',$e->getMessage());}
        }
    }
}
