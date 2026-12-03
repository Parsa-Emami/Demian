<?php

namespace Tests\Feature;

use Illuminate\Http\Request;
use Illuminate\Routing\Router;
use Tests\TestCase;

class RouteRegistrationTest extends TestCase
{
    public function test_required_routes_are_present_in_the_http_test_kernel(): void
    {
        /** @var Router $router */
        $router = $this->app->make(Router::class);
        $routes = $router->getRoutes();

        $this->assertNotNull($routes->getByName('studio'));
        $this->assertNotNull($routes->getByName('characters.index'));

        $activeEvent = $routes->match(Request::create('/api/v1/events/active', 'GET'));
        $startSession = $routes->match(Request::create('/api/v1/events/cafe-rush/sessions', 'POST'));

        $this->assertSame('api/v1/events/active', $activeEvent->uri());
        $this->assertSame('api/v1/events/{event}/sessions', $startSession->uri());
    }

    public function test_required_routes_are_reachable_through_the_http_kernel(): void
    {
        $this->withoutMiddleware(\App\Http\Middleware\AuthenticateCafeCashier::class);
        $this->withoutMiddleware(\App\Http\Middleware\RequireCafePermission::class);
        $version = json_decode(file_get_contents(base_path('package.json')), true)['version'];
        $this->get('/')
            ->assertOk()
            ->assertViewIs('demian')
            ->assertSee('data-character-list', false)
            ->assertSee('data-character-manager', false)
            ->assertSee('data-demian-scene', false)
            ->assertSee('data-runtime-version="' . $version . '-mobile-runner"', false);

        $this->getJson('/api/v1/events/active')
            ->assertOk()
            ->assertJsonPath('data.id', 'cafe-rush');
    }
}
