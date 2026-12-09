<?php
declare(strict_types=1);

final class BackupEnvelope
{
    public const MAX_BYTES=33554432;
    private const MAGIC="DEMIAN-BACKUP-V1\n";

    private static function key(#[SensitiveParameter] string $hex): string
    {
        if (!preg_match('/\A[a-f0-9]{64}\z/D',$hex)) throw new DomainException('Invalid backup key.');
        return hex2bin($hex);
    }
    private static function sha(string $sha): void
    {
        if (!preg_match('/\A[a-f0-9]{40}\z/D',$sha)) throw new DomainException('Invalid source revision.');
    }

    public static function seal(#[SensitiveParameter] string $plain,#[SensitiveParameter] string $key,string $sha): string
    {
        self::sha($sha);
        if ($plain==='' || strlen($plain)>self::MAX_BYTES) throw new DomainException('Backup payload exceeds bounds.');
        $nonce=random_bytes(12);
        $cipher=openssl_encrypt($plain,'aes-256-gcm',self::key($key),OPENSSL_RAW_DATA,$nonce,$tag,self::MAGIC.$sha,16);
        if ($cipher===false || strlen($tag)!==16) throw new DomainException('Backup encryption failed.');
        return self::MAGIC.$sha.$nonce.$tag.$cipher;
    }

    public static function open(#[SensitiveParameter] string $blob,#[SensitiveParameter] string $key,string $sha): string
    {
        self::sha($sha);
        $prefix=self::MAGIC.$sha;$offset=strlen($prefix);
        if (!str_starts_with($blob,$prefix) || strlen($blob)<=$offset+28 || strlen($blob)>$offset+28+self::MAX_BYTES) throw new DomainException('Invalid backup envelope.');
        $plain=openssl_decrypt(substr($blob,$offset+28),'aes-256-gcm',self::key($key),OPENSSL_RAW_DATA,substr($blob,$offset,12),substr($blob,$offset+12,16),$prefix);
        if ($plain===false) throw new DomainException('Backup authentication failed.');
        return $plain;
    }

    public static function receipt(string $blob,#[SensitiveParameter] string $key,string $sha,string $evidence): array
    {
        self::sha($sha);
        if (!preg_match('/\A[a-f0-9]{64}\z/D',$evidence) || $blob==='' || strlen($blob)>self::MAX_BYTES+100) throw new DomainException('Invalid backup receipt input.');
        $body=['schema'=>1,'source_sha'=>$sha,'archive_sha256'=>hash('sha256',$blob),'archive_bytes'=>strlen($blob),'evidence_sha256'=>$evidence];
        return $body+['seal'=>hash_hmac('sha256',json_encode(['dea55-receipt-v1',$body],JSON_THROW_ON_ERROR),self::key($key))];
    }

    public static function verifyReceipt(array $r,string $blob,#[SensitiveParameter] string $key,string $sha,string $evidence): void
    {
        $expected=self::receipt($blob,$key,$sha,$evidence);
        if (array_keys($r)!==array_keys($expected) || !is_string($r['seal']) || !hash_equals($expected['seal'],$r['seal']) || $r!==$expected) throw new DomainException('Backup receipt mismatch.');
    }
}
if (realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) {
    try {
        if (getenv('CI')!=='true'||getenv('APP_ENV')!=='testing') throw new DomainException('Disposable CI only.');
        $mode=$argv[1]??'';$sha=getenv('GITHUB_SHA')?:'';
        $key=getenv('DEA55_ARCHIVE_KEY')?:'';$receiptKey=getenv('DEA55_RECEIPT_KEY')?:'';
        if ($key===$receiptKey) throw new DomainException('Separate keys required.');
        $input=stream_get_contents(STDIN,BackupEnvelope::MAX_BYTES+101);
        if ($input===false || !feof(STDIN)) throw new DomainException('Bounded input exceeded.');
        if ($mode==='seal') echo BackupEnvelope::seal($input,$key,$sha);
        elseif ($mode==='receipt'||$mode==='verify-open') {
            $evidence=hash_file('sha256',$argv[2]);
            if ($evidence===false) throw new DomainException('Missing evidence.');
            if ($mode==='receipt') echo json_encode(BackupEnvelope::receipt($input,$receiptKey,$sha,$evidence),JSON_THROW_ON_ERROR);
            else {
                $r=json_decode(file_get_contents($argv[3]),true,8,JSON_THROW_ON_ERROR);
                BackupEnvelope::verifyReceipt($r,$input,$receiptKey,$sha,$evidence);
                echo BackupEnvelope::open($input,$key,$sha);
            }
        } else throw new DomainException('Unsupported operation.');
    } catch (Throwable $e) {fwrite(STDERR,"Backup envelope rejected.\n");exit(3);}
}
