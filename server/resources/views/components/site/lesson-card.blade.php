{{-- Lesson 1 as the app's home card says it, drawn from the course itself (App\Support\Site\FirstLesson), and its unit's lessons as a path with
     the paper airplane waiting at the first ring (css/paper-for.css, .s-lesson1). Its words are the app's (App\Support\Site\AppWords). --}}
@props(['lesson'])
@php($n = max(2, (int) $lesson['lessons']))
@php($way = \App\Support\Site\FirstLesson::places($n))
<div {{ $attributes->class(['s-lesson1', 'pp-sheet', 'pp-sheet-white']) }}>
    <p class="s-eyebrow"><b aria-hidden="true">1</b>{{ \App\Support\Site\AppWords::fill('home.lead.unit', ['number' => 1, 'title' => $lesson['unit']]) }}</p>
    <p class="s-lesson1-h pp-t">{{ $lesson['title'] }}</p>
    <p>{{ \App\Support\Site\AppWords::fill('home.lead.lessonOf', ['place' => 1, 'total' => $n, 'minutes' => \App\Support\Site\FirstLesson::MINUTES]) }}</p>
    <div class="s-lesson1-way" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="{{ \App\Support\Site\FirstLesson::path() }}" vector-effect="non-scaling-stroke" /></svg>
        @foreach ($way as $at)
            <i style="--x: {{ $at['x'] }}%; --y: {{ $at['y'] }}%" @class(['is-first' => $loop->first, 'is-last' => $loop->last])>@unless ($loop->first)<x-site.icon name="note" size="17" />@endunless</i>
        @endforeach
        <img src="/icons/home/plane.webp" alt="" width="160" height="103" decoding="async" style="--y: {{ $way[0]['y'] }}%">
    </div>
</div>
