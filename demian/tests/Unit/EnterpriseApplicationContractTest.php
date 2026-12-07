<?php

namespace Tests\Unit;

use App\Application\Analytics\RetentionReader;
use App\Application\Analytics\RetentionRows;
use App\Application\Analytics\RetentionSnapshot;
use App\Application\Analytics\V1\RetentionQuery;
use App\Application\Contracts\ErrorCode;
use App\Application\Contracts\EventEnvelope;
use App\Application\Contracts\Result;
use DateTimeImmutable;
use Demian\Architecture\ContractGovernance;
use Domain\Economy\Events\V1\RewardIssued;
use Domain\Shared\Clock;
use LogicException;
use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__,2).'/tools/architecture/ContractGovernance.php';

final class EnterpriseApplicationContractTest extends TestCase
{
    private function read(string $path): array
    {
        return json_decode(file_get_contents(dirname(__DIR__,2).'/docs/enterprise-architecture/'.$path),true,flags:JSON_THROW_ON_ERROR);
    }

    public function test_registered_contracts_and_adr_registry(): void
    {
        self::assertSame([],ContractGovernance::validate($this->read('contracts/registry.json'),$this->read('contracts/v1-baseline.json')));
        self::assertSame([],ContractGovernance::validateAdr($this->read('adr/registry.json')));
    }

    public function test_removal_type_change_and_required_field_change_are_rejected(): void
    {
        $baseline=$this->read('contracts/v1-baseline.json');
        $id='analytics.retention.query.v1';
        foreach (['remove','type','required'] as $change) {
            $candidate=$baseline;
            if ($change==='remove') unset($candidate['contracts'][$id]);
            if ($change==='type') $candidate['contracts'][$id]['fields']['days']['type']='string';
            if ($change==='required') $candidate['contracts'][$id]['fields']['days']['required']=true;
            self::assertContains('Published version removed or changed: '.$id,ContractGovernance::validate($candidate,$baseline,false));
        }
        $candidate=$baseline;
        $candidate['contracts']['analytics.retention.query.v2']=$baseline['contracts'][$id];
        self::assertSame([],ContractGovernance::validate($candidate,$baseline,false));
    }

    public function test_adr_cannot_rewrite_history_or_supersede_future_decision(): void
    {
        $baseline=$this->read('adr/registry.json');
        $candidate=$baseline;
        $candidate['decisions'][0]['decision']='Different';
        $candidate['decisions'][0]['supersedes']=['ADR-028'];
        $errors=ContractGovernance::validateAdr($candidate,$baseline);
        self::assertContains('Prior ADR rewritten or removed: ADR-001',$errors);
        self::assertContains('Unknown or forward ADR supersession: ADR-001',$errors);
    }

    public function test_typed_query_preserves_legacy_result_keys_and_values(): void
    {
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-11-17T12:00:00Z'));
        $reader=$this->createStub(RetentionReader::class);
        $reader->method('read')->willReturn(new RetentionRows([['joined'=>'2026-11-01','active_days'=>['2026-11-02']]],false));
        $useCase=new RetentionSnapshot($clock,$reader);
        $expected=['status'=>'ok','timezone'=>'Asia/Tehran','as_of'=>'2026-11-17','days'=>90,
            'definition'=>'Exact-day verified-play retention of surviving registered accounts; mature days only.',
            'limitations'=>['Practice and unregistered play excluded','Deleted accounts excluded','Not a causal measure of game quality'],
            'players'=>1,'truncated'=>false,'cohorts'=>[['joined'=>'2026-11-01','players'=>1,'d1'=>['returned'=>1,'eligible'=>1,'percent'=>100.0],'d7'=>['returned'=>0,'eligible'=>1,'percent'=>0.0],'d30'=>null]]];
        $result=$useCase->handle(new RetentionQuery());
        self::assertTrue($result->isSuccess());
        self::assertSame($useCase->execute(),$result->value());
        self::assertSame(array_keys($expected),array_keys($result->value()));
        self::assertSame($expected['cohorts'][0]['d1'],$result->value()['cohorts'][0]['d1']);
        self::assertSame($expected['as_of'],$result->value()['as_of']);
    }

    public function test_error_result_is_fail_closed_and_does_not_expose_exception(): void
    {
        $result=Result::failure(ErrorCode::Forbidden);
        self::assertFalse($result->isSuccess());
        self::assertSame(['ok'=>false,'data'=>null,'error'=>'forbidden'],$result->toArray());
        $this->expectException(LogicException::class);
        $result->value();
    }

    public function test_versioned_event_has_explicit_metadata_and_minimized_payload(): void
    {
        $envelope=new EventEnvelope('evt-1',new DateTimeImmutable('2026-12-07T08:00:00+03:30'),new RewardIssued('reward-1'),'corr-1');
        self::assertSame(['event_id'=>'evt-1','type'=>'economy.reward.issued.v1','occurred_at'=>'2026-12-07T04:30:00.000000Z','correlation_id'=>'corr-1','payload'=>['reward_id'=>'reward-1']],$envelope->toArray());
    }
}
