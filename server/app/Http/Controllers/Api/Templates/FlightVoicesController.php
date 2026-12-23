<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Templates;

use App\Actions\Templates\CarryVoicesOver;
use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Resources\FlightVoiceResource;
use App\Models\FlightVoice;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Rights\RightsHere;
use App\Support\Templates\Catalogue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * templates.flightVoices: a song's real voices in keys other than its own, for Fly the Song. For whoever may have the song's own
 * voices (templates.show), and nowhere the song is withheld.
 */
final class FlightVoicesController extends Controller
{
    public function __invoke(Request $request, string $template, Catalogue $catalogue, RightsHere $rights): JsonResponse
    {
        $user = $request->user();
        $user = $user instanceof User ? $user : null;
        $song = Template::query()->official()->with('currentVersion')->where('slug', $template)->whereNull('deleted_at')->whereNotNull('current_version_id')->first();

        // A song not in the library is nobody's but staff's, as far as anyone else can tell.
        $staff = $user !== null && ($user->is_admin || $user->is_editor);
        if ($song === null || ($song->withdrawn_at !== null && ! $staff)) {
            throw new Refusal(404, 'not_found');
        }

        if (! $staff && ($withheld = $rights->withheld($song, RightsHere::country($request))) !== null) {
            throw new Refusal(451, 'not_available_here', $withheld);
        }

        if ($catalogue->grant($song, $user) === null && ! Catalogue::isOpen($song)) {
            throw new Refusal(403, 'account_required');
        }

        $voices = self::voices($song);

        return response()->json(['data' => $voices->map(static fn (FlightVoice $voice): array => FlightVoiceResource::of($voice))->all()]);
    }

    /**
     * The song's voices for its notes as they are now: a new version keeps each voice whose own part sings the same in it, whatever
     * changed in the words or the other parts. One for each part and key, the newest.
     *
     * @return Collection<int, FlightVoice>
     */
    private static function voices(Template $song): Collection
    {
        $now = (array) $song->currentVersion?->data;
        $older = TemplateVersion::query()->where('template_id', $song->id)->whereIn('id', FlightVoice::query()->select('template_version_id'))->get(['id', 'data'])->keyBy('id');

        return FlightVoice::query()->with('submission.assignment.singer.user')->whereIn('template_version_id', $older->modelKeys())->orderByDesc('published_at')->orderByDesc('id')->get()
            ->filter(static fn (FlightVoice $voice): bool => $voice->template_version_id === $song->current_version_id
                || CarryVoicesOver::sameMusic((array) $older->get($voice->template_version_id)?->data, $now, $voice->part_key))
            ->unique(static fn (FlightVoice $voice): string => $voice->part_key.':'.$voice->transpose)
            ->sortBy([['part_key', 'asc'], ['transpose', 'asc']])->values()->toBase();
    }
}
