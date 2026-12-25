{{-- What stands above the night a designed course page ends in, so the night runs into the foot as it's drawn: Fly the Song's band and the
     line for a correction, which site/course puts after a page without a night of its own. --}}
@section('close-inline', '1')
<div class="pc-last">
    @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('course', ($page['slug'] ?? '') === 'perfect-your-pitch' ? 'pitch' : null)])
    @php($correction = \App\Support\Site\Correction::here())
    @if ($correction !== null)
        <div class="s-wrap s-fix-wrap"><x-site.correction :type="$correction['type']" :title="$correction['title']" /></div>
    @endif
</div>
