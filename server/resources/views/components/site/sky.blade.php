{{-- A public page's painted top (css/paper-kit.css, .pp-top): the first thing in its first section, reaching up behind the header and torn at
     its foot. `hour` is the page's own (Hillel's drawings, 2026-12-24): morning for most, golden for the hymns and some courses, night, or a
     strip of sky over a page to read. `flip` mirrors it, for a page whose words need the other side. The dark theme is always the night. --}}
@props(['hour' => 'morning', 'flip' => false])
<div class="pp-sky pp-sky-{{ $hour }}" aria-hidden="true" @if ($flip) data-flip @endif><i></i><i class="pp-tear"></i></div>
