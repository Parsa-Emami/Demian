<?php

namespace Tests\Feature;

use App\Models\Character;
use App\Services\Characters\CharacterAssetService;
use Database\Seeders\BuiltinCharacterSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CharacterManagerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(\App\Http\Middleware\AuthenticateCafeCashier::class);
        $this->withoutMiddleware(\App\Http\Middleware\RequireCafePermission::class);
    }

    public function test_studio_page_is_available(): void
    {
        $this->withoutExceptionHandling();
        $this->get('/')
            ->assertOk()
            ->assertSee('data-character-list', false)
            ->assertSee('data-selection-hero', false);
    }

    public function test_only_the_two_current_packs_are_seeded_and_can_be_selected(): void
    {
        $this->seed(BuiltinCharacterSeeder::class);
        $ids = Character::query()->pluck('id', 'slug')->all();
        $this->seed(BuiltinCharacterSeeder::class);

        $this->assertSame(['helia'], config('demian-arcade.characters'));
        $this->assertSame(['helia', 'hannaneh'], config('demian-arcade.studio_characters'));
        $this->assertSame($ids, Character::query()->pluck('id', 'slug')->all());
        $this->assertDatabaseCount('characters', 2);
        $this->getJson('/characters')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.slug', 'helia')->assertJsonPath('data.0.is_active', true)
            ->assertJsonPath('data.1.slug', 'hannaneh')->assertJsonPath('data.1.is_active', false);

        foreach (['hannaneh' => ['HANNANEH / حنانه', 'webp'], 'helia' => ['HELIA / هلیا', 'png']] as $slug => [$name, $format]) {
            $character = Character::findOrFail($ids[$slug]);
            $this->assertSame($name, $character->name);
            $this->assertSame('ground-runner', $character->settings['locomotion_style']);
            $this->assertSame(16, $character->settings['asset_pack_version']);
            $this->assertFileExists(public_path($character->sprite_sheet_path));
            $this->assertFileExists(public_path($character->atlas_path));
            foreach (['desktop', 'mobile', 'compact'] as $device) {
                $manifest = app(CharacterAssetService::class)->getOptimizedManifest($character->id, $device);
                $this->assertSame($slug === 'helia', $manifest['is_production_ready']);
                $this->assertSame($slug === 'helia' ? 'gold_standard_production' : 'practice_candidate', $manifest['production_status']);
                $this->assertSame(16, $manifest['pack_version']);
                $atlas = "assets/characters/{$slug}/{$slug}-atlas-v16-{$device}.json";
                $image = "assets/characters/{$slug}/{$slug}-spritesheet-v16-{$device}.{$format}";
                $this->assertSame(asset($atlas), $manifest['atlas']);
                $this->assertSame(asset($image), $manifest['image']);
                $this->assertFileExists(public_path($atlas));
                $this->assertFileExists(public_path($image));
            }

            $this->postJson("/characters/{$character->id}/activate")
                ->assertOk()->assertJsonPath('data.slug', $slug)->assertJsonPath('data.is_active', true);
            $this->getJson('/characters')->assertOk()->assertJsonPath('data.0.slug', $slug);
            $this->assertSame(1, Character::query()->where('is_active', true)->count());
            $this->patchJson("/characters/{$character->id}", ['slug' => 'retired'])->assertUnprocessable();
        }
    }

    public function test_stale_records_cannot_be_played_and_reseeding_preserves_uploaded_records(): void
    {
        $row = [
            'name' => 'Retired', 'slug' => 'retired', 'is_builtin' => true, 'is_active' => true,
            'sprite_sheet_path' => 'unused.png', 'atlas_path' => 'unused.json',
        ];
        $retired = Character::create($row);
        $upload = Character::create([...$row, 'slug' => 'private', 'is_builtin' => false, 'is_active' => false]);
        $old = Character::create([...$row, 'slug' => 'helia', 'is_active' => false]);

        $this->getJson('/characters')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'helia');
        $this->getJson("/characters/{$retired->id}")->assertNotFound();
        $this->postJson("/characters/{$retired->id}/activate")->assertNotFound();
        $this->postJson("/characters/{$upload->id}/activate")->assertNotFound();

        $this->seed(BuiltinCharacterSeeder::class);

        $this->assertModelMissing($retired);
        $this->assertModelExists($upload);
        $this->assertSame('helia', $old->fresh()->slug);
        $this->assertTrue($old->fresh()->is_active);
        $this->getJson('/characters')->assertOk()->assertJsonCount(2, 'data');
    }
}
