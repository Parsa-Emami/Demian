<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseStaffInvitations;
use App\Infrastructure\Tenancy\DatabaseTenantAdministration;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class StaffLifecycleController
{
    public function __construct(private TenantRequestContext $requests,private DatabaseStaffInvitations $invites,private DatabaseTenantAdministration $staff) {}

    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy'=>'no-referrer','X-Frame-Options'=>'DENY'];
        try {
            if (!app()->environment('testing') || config('demian-coupons.dea22_fixture_enabled')!==true || !$request->isMethod('POST') || !$request->isJson() || $request->query->count()!==0 || strlen($request->getContent())>4096) throw new ContextDenied();
            $host=$this->requests->validatedHost($request);
            $data=$request->json()->all();$keys=array_keys($data);sort($keys);
            if (!is_string($data['membership_id']??null)) throw new ContextDenied();
            $id=new MembershipId($data['membership_id']);$action=$data['action']??null;
            $values=$request->headers->all('authorization');
            if ($action==='accept' && $keys===['action','login','membership_id','password','secret'] && $values===[] && is_string($data['secret']) && is_string($data['login']) && is_string($data['password'])) return response()->json($this->invites->accept($host,$id,$data['secret'],$data['login'],$data['password']),200,$headers);
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$match)) throw new ContextDenied();
            if ($action==='invite' && $keys===['action','membership_id','role','staff_id','target_branch'] && is_string($data['role']) && is_string($data['staff_id']) && ($data['target_branch']===null || is_string($data['target_branch']))) return response()->json($this->invites->issue($host,$match[1],$id,new StaffId($data['staff_id']),StaffRole::from($data['role']),$data['target_branch']===null?null:new BranchId($data['target_branch'])),201,$headers);
            if ($action==='revoke_sessions' && $keys===['action','membership_id','revision'] && is_int($data['revision'])) return response()->json(['revoked_sessions'=>$this->staff->revokeMembershipSessions($host,$match[1],$id,$data['revision'])],200,$headers);
            if ($action==='change' && $keys===['action','membership_id','revision','state'] && is_int($data['revision']) && is_string($data['state'])) {
                $next=MembershipState::from($data['state']);
                $old=$this->staff->readMembership($host,$match[1],$id);
                if ($old->role===StaffRole::OrganizationOwner || ($old->state===MembershipState::Invited && $next===MembershipState::Active)) throw new ContextDenied();
                $s=$this->staff->changeMembership($host,$match[1],$id,$next,$data['revision']);
                return response()->json(['membership_id'=>$id->value,'state'=>$s->state->value,'revision'=>$s->revision],200,$headers);
            }
            throw new ContextDenied();
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Staff operation unavailable.'],403,$headers);
        }
    }
}
