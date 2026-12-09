<?php
declare(strict_types=1);
namespace Domain\Tenancy\Localization;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;

final readonly class CompetitionWindow
{
    public const UTC_VERSION='utc-window-v1';
    public const LOCAL_VERSION='tenant-wall-v1';

    private function __construct(public DateTimeImmutable $starts,public DateTimeImmutable $ends,public array $terms) {}

    private static function instant(string $value): DateTimeImmutable
    {
        if (!preg_match('/\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}\z/D',$value)) throw new DomainException('Explicit numeric offset required.');
        $date=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:sP',$value);
        if (!$date || $date->format('Y-m-d\TH:i:sP')!==$value) throw new DomainException('Invalid wall time.');
        return $date;
    }

    public static function fromLocal(TenantLocale $profile,string $start,string $end): self
    {
        $zone=new DateTimeZone($profile->timezone);
        $from=self::instant($start);$until=self::instant($end);
        foreach ([[$from,$start],[$until,$end]] as [$date,$text]) {
            if ($date->setTimezone($zone)->format('Y-m-d\TH:i:sP')!==$text) throw new DomainException('Wall time or offset does not exist in tenant timezone.');
        }
        return self::restore(['clock_version'=>self::LOCAL_VERSION,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,'start_local'=>$start,'end_local'=>$end]);
    }

    public static function restore(array $terms): self
    {
        if (array_keys($terms)!==['clock_version','timezone','configuration_revision','start_local','end_local'] ||
            $terms['clock_version']!==self::LOCAL_VERSION || !is_string($terms['timezone']) || !is_int($terms['configuration_revision']) ||
            !is_string($terms['start_local']) || !is_string($terms['end_local'])) throw new DomainException('Invalid frozen clock terms.');
        new TenantLocale('en',$terms['timezone'],$terms['configuration_revision']);
        $utc=new DateTimeZone('UTC');
        $from=self::instant($terms['start_local'])->setTimezone($utc);
        $until=self::instant($terms['end_local'])->setTimezone($utc);
        if ($until<=$from || $until>$from->modify('+31 days')) throw new DomainException('Invalid competition duration.');
        return new self($from,$until,$terms);
    }

    public function contains(DateTimeImmutable $instant): bool
    {
        return $instant>=$this->starts && $instant<$this->ends;
    }
}
