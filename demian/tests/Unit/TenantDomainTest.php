<?php

declare(strict_types=1);

namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantSnapshot;
use Domain\Tenancy\TenantState;
use DomainException;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

final class TenantDomainTest extends TestCase
{
    private function id(): TenantId
    {
        return new TenantId('019b1234-5678-7abc-8def-123456789abc');
    }

    private function other(): TenantId
    {
        return new TenantId('12345678-1234-4abc-9def-123456789abc');
    }

    private function time(): DateTimeImmutable
    {
        return new DateTimeImmutable('2026-12-07T12:00:00+03:30');
    }

    private function pending(): Tenant
    {
        return Tenant::register(Scope::platform(), $this->id(), new OrganizationName('کافه دمیان'), $this->time());
    }

    private function rejects(callable $action, string $exception = DomainException::class): void
    {
        try {
            $action();
        } catch (DomainException|InvalidArgumentException|TenantConcurrencyConflict $error) {
            self::assertInstanceOf($exception, $error);
            return;
        }
        self::fail('Invalid operation was accepted.');
    }

    public function test_ids_and_names_are_validated_without_normalization_or_default_tenant(): void
    {
        self::assertTrue($this->id()->equals(new TenantId($this->id()->value)));
        self::assertFalse($this->id()->equals($this->other()));
        foreach (['','platform','default','0','00000000-0000-0000-0000-000000000000',strtoupper($this->id()->value),'019b1234-5678-1abc-8def-123456789abc','019b1234-5678-7abc-0def-123456789abc',$this->id()->value."\n"] as $bad) {
            $this->rejects(fn()=>new TenantId($bad), InvalidArgumentException::class);
        }
        foreach (['',' ',' padded','name ', "\x00a", "a\nb",str_repeat('a',161),"a\u{202E}b"] as $bad) {
            $this->rejects(fn()=>new OrganizationName($bad), InvalidArgumentException::class);
        }
        self::assertSame('کافه دمیان',(new OrganizationName('کافه دمیان'))->value);
    }

    public function test_state_machine_exhaustively_accepts_only_defined_edges(): void
    {
        $allowed=['pending'=>['active','archived'],'active'=>['suspended'],'suspended'=>['active','archived'],'archived'=>[]];
        foreach (TenantState::cases() as $from) foreach (TenantState::cases() as $to) {
            self::assertSame(in_array($to->value,$allowed[$from->value],true),$from->allows($to),$from->value.' -> '.$to->value);
        }
    }

    public function test_lifecycle_is_immutable_and_events_have_stable_contracts(): void
    {
        $p=$this->pending();
        $a=$p->transition(Scope::platform(),TenantState::Active,$this->time());
        $s=$a->transition(Scope::platform(),TenantState::Suspended,$this->time());
        $r=$s->transition(Scope::platform(),TenantState::Active,$this->time());
        $closed=$r->transition(Scope::platform(),TenantState::Suspended,$this->time())->transition(Scope::platform(),TenantState::Archived,$this->time());
        self::assertSame(TenantState::Pending,$p->snapshot()->state);
        self::assertSame(6,$closed->snapshot()->revision);
        self::assertSame('UTC',$closed->snapshot()->changedAt->getTimezone()->getName());
        self::assertCount(6,$closed->events());
        self::assertSame('tenancy.tenant.registered.v1',$p->events()[0]::contractId());
        self::assertSame(['tenant_id'=>$this->id()->value,'state'=>'pending','revision'=>1],$p->events()[0]->payload());
        self::assertSame('tenancy.tenant.state-changed.v1',$a->events()[1]::contractId());
        self::assertSame(['tenant_id'=>$this->id()->value,'from'=>'pending','to'=>'active','revision'=>2],$a->events()[1]->payload());
        $this->rejects(fn()=>$closed->transition(Scope::platform(),TenantState::Active,$this->time()));
        $this->rejects(fn()=>$a->transition(Scope::platform(),TenantState::Active,$this->time()));
        $this->rejects(fn()=>$a->transition(Scope::platform(),TenantState::Archived,$this->time()));
        $this->rejects(fn()=>$p->transition(Scope::platform(),TenantState::Suspended,$this->time()));
        self::assertSame(2,$p->transition(Scope::platform(),TenantState::Archived,$this->time())->snapshot()->revision);
    }

    public function test_scope_rejects_cross_tenant_and_platform_fallback(): void
    {
        $p=$this->pending();
        $a=$p->transition(Scope::platform(),TenantState::Active,$this->time());
        $a->requireActiveTenant(Scope::tenant($this->id()));
        $this->rejects(fn()=>$a->requireActiveTenant(Scope::tenant($this->other())));
        $this->rejects(fn()=>$a->requireActiveTenant(Scope::platform()));
        $this->rejects(fn()=>$p->requireActiveTenant(Scope::tenant($this->id())));
        $this->rejects(fn()=>$a->transition(Scope::tenant($this->id()),TenantState::Suspended,$this->time()));
        $this->rejects(fn()=>Tenant::register(Scope::tenant($this->id()),$this->other(),new OrganizationName('Other'),$this->time()));
        $s=$a->transition(Scope::platform(),TenantState::Suspended,$this->time());
        $this->rejects(fn()=>$s->requireActiveTenant(Scope::tenant($this->id())));
        $this->rejects(fn()=>$s->transition(Scope::platform(),TenantState::Archived,$this->time())->requireActiveTenant(Scope::tenant($this->id())));
    }

    public function test_restore_does_not_reemit_events_and_rejects_impossible_snapshots(): void
    {
        $a=$this->pending()->transition(Scope::platform(),TenantState::Active,$this->time());
        $restored=Tenant::restore($a->snapshot());
        self::assertSame($a->snapshot(),$restored->snapshot());
        self::assertSame([],$restored->events());
        $this->rejects(fn()=>$restored->transition(Scope::platform(),TenantState::Suspended,$this->time()->modify('-1 second')));
        $this->rejects(fn()=>new TenantSnapshot($this->id(),new OrganizationName('Cafe'),TenantState::Active,1,$this->time(),$this->time()),InvalidArgumentException::class);
        $this->rejects(fn()=>new TenantSnapshot($this->id(),new OrganizationName('Cafe'),TenantState::Suspended,2,$this->time(),$this->time()),InvalidArgumentException::class);
        $this->rejects(fn()=>new TenantSnapshot($this->id(),new OrganizationName('Cafe'),TenantState::Pending,1,$this->time(),$this->time()->modify('-1 second')),InvalidArgumentException::class);
        self::assertCount(1,$restored->transition(Scope::platform(),TenantState::Suspended,$this->time())->events());
    }

    public function test_repository_contract_fixture_rejects_duplicate_and_stale_writes(): void
    {
        $repository=new class implements TenantRepository {
            private array $rows=[];
            public function find(Scope $scope,TenantId $id): ?Tenant {
                $scope->requirePlatform();
                return isset($this->rows[$id->value])?Tenant::restore($this->rows[$id->value]):null;
            }
            public function insert(Scope $scope,Tenant $tenant): void {
                $scope->requirePlatform();
                $s=$tenant->snapshot();
                if (isset($this->rows[$s->id->value]) || $s->revision!==1) throw new TenantConcurrencyConflict();
                $this->rows[$s->id->value]=$s;
            }
            public function replace(Scope $scope,Tenant $tenant,int $expectedRevision): void {
                $scope->requirePlatform();
                $s=$tenant->snapshot();
                $old=$this->rows[$s->id->value]??null;
                if (!$old || $old->revision!==$expectedRevision || $s->revision!==$expectedRevision+1 || !$old->state->allows($s->state) || $old->name->value!==$s->name->value || $old->createdAt!=$s->createdAt || $s->changedAt<$old->changedAt) throw new TenantConcurrencyConflict();
                $this->rows[$s->id->value]=$s;
            }
        };
        $platform=Scope::platform();
        self::assertNull($repository->find($platform,$this->id()));
        $p=$this->pending();
        $repository->insert($platform,$p);
        $this->rejects(fn()=>$repository->insert($platform,$p),TenantConcurrencyConflict::class);
        $this->rejects(fn()=>$repository->find(Scope::tenant($this->id()),$this->id()));
        $a=$repository->find($platform,$this->id())->transition($platform,TenantState::Active,$this->time());
        $repository->replace($platform,$a,1);
        $this->rejects(fn()=>$repository->replace($platform,$a,1),TenantConcurrencyConflict::class);
        self::assertSame(2,$repository->find($platform,$this->id())->snapshot()->revision);
        self::assertSame([],$repository->find($platform,$this->id())->events());
    }
}
