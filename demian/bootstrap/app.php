<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: function (): void {
            // Separate tenant fixture routes; never mount on the legacy web/API groups.
            if (!app()->environment('testing')) return;
            \Illuminate\Support\Facades\Route::match(['GET','POST'],'/_dea-closure02/player/{operation}',\App\Http\Tenancy\PlayerBoundaryController::class)
                ->whereIn('operation',['exchange','revoke','rewards','check-in','leaderboard','submit-run']);
            \Illuminate\Support\Facades\Route::post('/_dea-closure02b/player/{operation}',\App\Http\Tenancy\NativePlayerController::class)
                ->whereIn('operation',['profile','start','complete','recovery-code','recover','coupons']);
            \Illuminate\Support\Facades\Route::post('/api/v1/native/{audience}/{operation}',\App\Http\Tenancy\NativeRuntimeGateway::class)
                ->whereIn('audience',['player','staff'])->where('operation','[a-z-]{1,32}');
            \Illuminate\Support\Facades\Route::get('/_dea43/analytics/{days}/{format}/{branch_ref?}',\App\Http\Tenancy\TenantAnalyticsController::class)
                ->where('days','7|30|90')->whereIn('format',['json','csv','html'])->where('branch_ref','[a-f0-9-]{36}');
            \Illuminate\Support\Facades\Route::get('/_dea45/retention/{days}/{format}',\App\Http\Tenancy\TenantRetentionController::class)
                ->where('days','7|30|90')->whereIn('format',['json','csv','html']);
            \Illuminate\Support\Facades\Route::get('/_dea46/cohorts/{days}/{period}/{basis}/{game}/{format}',\App\Http\Tenancy\TenantCohortController::class)
                ->where('days','7|30|90')->whereIn('period',['day','week','month'])->whereIn('basis',['first-play','profile'])->whereIn('game',['all','dino-run','open-world','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift'])->whereIn('format',['json','csv','html']);
            \Illuminate\Support\Facades\Route::get('/_dea47/customer-value/{days}/{format}',\App\Http\Tenancy\TenantCustomerValueController::class)
                ->where('days','7|30|90')->whereIn('format',['json','csv','html']);
            \Illuminate\Support\Facades\Route::get('/_dea48/campaigns/{days}/{format}',\App\Http\Tenancy\TenantCampaignPerformanceController::class)
                ->where('days','7|30|90')->whereIn('format',['json','csv','html']);
            \Illuminate\Support\Facades\Route::get('/_dea50/revenue/{days}/{format}',\App\Http\Tenancy\PlatformSaasRevenueController::class)
                ->where('days','7|30|90')->whereIn('format',['json','csv','html']);
            \Illuminate\Support\Facades\Route::get('/_dea-native/{asset?}',\App\Http\Tenancy\NativeRuntimePage::class)
                ->whereIn('asset',['client.mjs','page.mjs','page.css','runner.mjs','manifest.webmanifest','icon-192.png','icon-512.png','locale.mjs']);
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Laravel applies the default web and API middleware groups to the
        // route files registered above.
        // All currently registered web/API routes are legacy. Tenant routes must
        // use a separate explicitly authorized middleware group.
        $middleware->append(\App\Http\Middleware\ObserveEnterpriseRequest::class);
        $middleware->prependToGroup('web', \App\Http\Middleware\RequireLegacyOrigin::class);
        $middleware->prependToGroup('api', \App\Http\Middleware\RequireLegacyOrigin::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Database-backed throttling can fail before the readiness controller runs.
        // Preserve the throttle and origin boundary; normalize only this probe's database failure.
        $exceptions->render(function (\Illuminate\Database\QueryException $error, Request $request) {
            if (!$request->isMethod('GET') || $request->path() !== 'api/v1/arcade/health') return null;
            $releaseFile = base_path('.mobile11-release');
            $release = is_file($releaseFile) ? trim((string) file_get_contents($releaseFile)) : 'local';
            return response()->json(['status'=>'unavailable','release'=>$release],503)
                ->header('Cache-Control','no-store, private')
                ->header('X-Content-Type-Options','nosniff');
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request): bool => $request->is('api/*') || $request->expectsJson(),
        );
    })
    ->create();
