<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(\Domain\Shared\Clock::class, \App\Infrastructure\UtcClock::class);
        $this->app->singleton(\Domain\Shared\TransactionRunner::class, \App\Infrastructure\DatabaseTransaction::class);
        $this->app->bind(\App\Application\Analytics\RetentionReader::class, \App\Infrastructure\Analytics\DatabaseRetentionReader::class);
        $this->app->bind(\Domain\Tenancy\TenantRepository::class, \App\Infrastructure\Tenancy\DatabaseTenantRepository::class);
        $this->app->bind(\Domain\Tenancy\Branch\BranchRepository::class, \App\Infrastructure\Tenancy\DatabaseBranchRepository::class);
        $this->app->bind(\Domain\Tenancy\Staff\StaffMembershipRepository::class, \App\Infrastructure\Tenancy\DatabaseStaffMembershipRepository::class);
        $this->app->bind(\App\Application\Tenancy\TenantContextReader::class, \App\Infrastructure\Tenancy\DatabaseTenantContextReader::class);
        $this->app->bind(\App\Application\Tenancy\StaffSessionService::class, \App\Infrastructure\Tenancy\DatabaseStaffSessionService::class);
        $this->app->bind(\App\Application\Tenancy\TenantAdministration::class, \App\Infrastructure\Tenancy\DatabaseTenantAdministration::class);
    }

    /**
     * Throttling can execute before custom authentication middleware.
     * Never key an authenticated request bucket by a nullable player attribute.
     * Use the SHA-256 digest of the bearer instead: fixed length, no plaintext.
     */
    private static function arcadeTokenBucket(Request $request): string
    {
        $bearer = $request->bearerToken();
        return is_string($bearer) && preg_match('/^[A-Za-z0-9]{64}$/D', $bearer)
            ? 'token:'.hash('sha256', $bearer)
            : 'guest:'.$request->ip();
    }

    public function boot(): void
    {
        // Shared public IPs (schools, mobile carriers and game cafés) must not
        // cause unrelated authenticated players to compete for the same
        // 10/20 per-minute run submission bucket.
        RateLimiter::for('arcade-public-ip', static fn (Request $request): Limit =>
            Limit::perMinute(1200)->by('arcade:ip:'.$request->ip()));

        // Anonymous game telemetry has a separate tighter IP-only bucket.
        RateLimiter::for('arcade-telemetry', static fn (Request $request): array => [
            Limit::perMinute(30)->by('arcade:telemetry:minute:'.$request->ip()),
            Limit::perHour(600)->by('arcade:telemetry:hour:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-registration', static fn (Request $request): array => [
            Limit::perMinute(60)->by('arcade:registration:minute:'.$request->ip()),
            Limit::perHour(180)->by('arcade:registration:hour:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-password-login', static function (Request $request): array {
            $contactDigest = app(\App\Services\Arcade\PlayerContact::class)
                ->rateLimitDigest($request);
            return [
                Limit::perMinute(120)->by('arcade:password:ip:'.$request->ip()),
                Limit::perHour(300)->by('arcade:password:hour:'.$request->ip()),
                Limit::perMinute(5)->by('arcade:password:contact:'.$contactDigest),
            ];
        });
        RateLimiter::for('arcade-password-change', static fn (Request $request): array => [
            Limit::perMinute(3)->by('arcade:password:change:'.self::arcadeTokenBucket($request)),
            Limit::perHour(12)->by('arcade:password:change:hour:'.self::arcadeTokenBucket($request)),
        ]);
        RateLimiter::for('arcade-run-start', static fn (Request $request): array => [
            Limit::perMinute(10)->by('arcade:start:player:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(500)->by('arcade:start:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-run-complete', static fn (Request $request): array => [
            Limit::perMinute(20)->by('arcade:complete:player:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(500)->by('arcade:complete:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-fraud-appeal', static fn (Request $request): array => [
            Limit::perHour(2)->by('arcade:fraud-appeal:player:'.self::arcadeTokenBucket($request)),
            Limit::perHour(50)->by('arcade:fraud-appeal:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-otp-send', static fn (Request $request): array => [
            Limit::perMinute(2)->by('arcade:otp:send:player:'.self::arcadeTokenBucket($request)),
            Limit::perHour(5)->by('arcade:otp:send:hour:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(40)->by('arcade:otp:send:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-otp-verify', static fn (Request $request): array => [
            Limit::perMinute(8)->by('arcade:otp:verify:player:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(150)->by('arcade:otp:verify:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-session-change', static fn (Request $request): Limit =>
            Limit::perMinute(3)->by('arcade:session:change:'.self::arcadeTokenBucket($request)));
        RateLimiter::for('arcade-recovery-issue', static fn (Request $request): array => [
            Limit::perMinute(3)->by('arcade:short-recovery:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(300)->by('arcade:short-recovery:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-backup-issue', static fn (Request $request): array => [
            Limit::perMinute(2)->by('arcade:backup:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(300)->by('arcade:backup:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-account-recover', static function (Request $request): array {
            $code = $request->input('recovery_code');
            $digest = hash('sha256', is_string($code) ? $code : '');
            return [
                Limit::perMinute(3)->by('arcade:recover:capability:'.$digest),
                Limit::perMinute(60)->by('arcade:recover:ip:'.$request->ip()),
                Limit::perHour(180)->by('arcade:recover:hour:'.$request->ip()),
            ];
        });
        // Dedicated acceptance bucket: validation mistakes must never consume
        // the destructive account-deletion allowance.
        RateLimiter::for('arcade-legal-ack', static fn (Request $request): array => [
            Limit::perMinute(10)->by('arcade:legal:player:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(120)->by('arcade:legal:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-player-rename', static fn (Request $request): Limit =>
            Limit::perMinute(5)->by('arcade:rename:'.self::arcadeTokenBucket($request)));

        RateLimiter::for('arcade-coupon-wallet', static fn (Request $request): Limit =>
            Limit::perMinute(12)->by('arcade:coupon-wallet:'.self::arcadeTokenBucket($request)));
        RateLimiter::for('arcade-coupon-support', static fn (Request $request): array => [
            Limit::perMinute(5)->by('arcade:support:player:'.self::arcadeTokenBucket($request)),
            Limit::perMinute(100)->by('arcade:support:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-shop', static fn (Request $request): array => [
            Limit::perMinute(90)->by('arcade:shop:ip:'.$request->ip()),
            Limit::perHour(1500)->by('arcade:shop:hour:'.$request->ip()),
        ]);
        // A destructive operation must have its own rate-limit bucket.
        // Numeric throttle:2,1 could share a guest/IP bucket with unrelated
        // arcade routes, causing a valid account deletion to be rate-limited.
        RateLimiter::for('arcade-profile-delete', static function (Request $request): Limit {
            $subject = self::arcadeTokenBucket($request);

            return Limit::perMinute(2)->by('arcade-profile-delete:'.$subject);
        });
        RateLimiter::for('arcade-cashier-login', static fn (Request $request): array => [
            Limit::perMinute(5)->by('cashier:login:ip:'.$request->ip()),
            Limit::perMinute(5)->by('cashier:login:username:'.
                hash('sha256', strtolower((string) $request->input('username')))),
        ]);
        RateLimiter::for('arcade-cashier-lookup', static fn (Request $request): array => [
            Limit::perMinute(20)->by('cashier:lookup:session:'.hash('sha256',
                (string) $request->session()->get('cafe_staff_id'))),
            Limit::perMinute(120)->by('cashier:lookup:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-cashier-admin', static fn (Request $request): array => [
            Limit::perMinute(3)->by('cashier:admin:id:'.
                (string) $request->session()->get('cafe_staff_id')),
            Limit::perHour(30)->by('cashier:admin:hour:id:'.
                (string) $request->session()->get('cafe_staff_id')),
            Limit::perMinute(30)->by('cashier:admin:ip:'.$request->ip()),
        ]);
        RateLimiter::for('arcade-cashier-redeem', static fn (Request $request): array => [
            Limit::perMinute(10)->by('cashier:redeem:session:'.hash('sha256',
                (string) $request->session()->get('cafe_staff_id'))),
            Limit::perMinute(120)->by('cashier:redeem:ip:'.$request->ip()),
        ]);
    }
}
