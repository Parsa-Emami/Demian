<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreCharacterRequest;
use App\Http\Requests\UpdateCharacterRequest;
use App\Models\Character;
use App\Services\Characters\CharacterAssetService;
use App\Services\Characters\CharacterIdentityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CharacterController extends Controller
{
    public function __construct(
        private readonly CharacterAssetService $assets,
        private readonly CharacterIdentityService $identity
    ) {
    }

    public function index(): JsonResponse
    {
        $installed = array_column($this->identity->roster()['characters'], 'slug');
        $characters = Character::query()
            ->where('is_builtin', true)
            ->whereIn('slug', $installed)
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get()
            ->map(fn (Character $character) => $character->toStudioArray());

        return response()->json(['data' => $characters]);
    }

    public function store(StoreCharacterRequest $request): JsonResponse
    {
        $validated = $request->validated();

        $paths = $this->assets->store(
            $validated['slug'],
            $request->file('sprite_sheet'),
            $request->file('atlas')
        );

        $character = DB::transaction(function () use ($validated, $paths): Character {
            return Character::query()->create([
                'name' => $validated['name'],
                'slug' => $validated['slug'],
                ...$paths,
                'is_builtin' => false,
                'is_active' => false,
                'settings' => isset($validated['settings'])
                    ? json_decode($validated['settings'], true)
                    : [],
            ]);
        });

        return response()->json([
            'message' => 'کاراکتر با موفقیت ساخته شد.',
            'data' => $character->fresh()->toStudioArray(),
        ], 201);
    }

    public function show(Character $character): JsonResponse
    {
        abort_if($character->is_builtin && !$this->identity->characterEntry($character->slug), 404);

        return response()->json(['data' => $character->toStudioArray()]);
    }

    public function update(
        UpdateCharacterRequest $request,
        Character $character
    ): JsonResponse {
        abort_if($character->is_builtin && !$this->identity->characterEntry($character->slug), 404);
        if ($character->is_builtin && ($request->hasFile('sprite_sheet') || $request->hasFile('atlas'))) {
            throw ValidationException::withMessages([
                'character' => 'فایل‌های کاراکترهای داخلی بازی قابل جایگزینی نیستند.',
            ]);
        }

        $validated = $request->validated();
        $updates = [];

        foreach (['name', 'slug'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updates[$field] = $validated[$field];
            }
        }

        if (array_key_exists('settings', $validated)) {
            $updates['settings'] = $validated['settings']
                ? json_decode($validated['settings'], true)
                : [];
        }

        $assetUpdates = $this->assets->replace(
            $character,
            $request->file('sprite_sheet'),
            $request->file('atlas')
        );

        $character->update([...$updates, ...$assetUpdates]);

        return response()->json([
            'message' => 'کاراکتر به‌روزرسانی شد.',
            'data' => $character->fresh()->toStudioArray(),
        ]);
    }

    public function activate(Character $character): JsonResponse
    {
        abort_unless($character->is_builtin && $this->identity->characterEntry($character->slug), 404);
        DB::transaction(function () use ($character): void {
            Character::query()
                ->whereKeyNot($character->getKey())
                ->update(['is_active' => false]);

            $character->update(['is_active' => true]);
        });

        return response()->json([
            'message' => 'کاراکتر فعال تغییر کرد.',
            'data' => $character->fresh()->toStudioArray(),
        ]);
    }

    public function destroy(Character $character): JsonResponse
    {
        if ($character->is_builtin) {
            return response()->json([
                'message' => 'کاراکترهای داخلی بازی قابل حذف نیستند.',
            ], 422);
        }

        DB::transaction(function () use ($character): void {
            $wasActive = $character->is_active;

            $this->assets->delete($character);
            $character->delete();

            if ($wasActive) {
                Character::query()
                    ->where('is_builtin', true)
                    ->where('slug', $this->identity->defaultActiveSlug())
                    ->first()
                    ?->update(['is_active' => true]);
            }
        });

        return response()->json(['message' => 'کاراکتر حذف شد.']);
    }
}
