{{-- A public page's painted top (css/paper-kit.css, .pp-top): the first thing in its first section, reaching up behind the header and torn at
     its foot. `hour` is the kind of page it is (Hillel's designer's second pass, 2026-12-25): morning to arrive and choose (Songs, collections,
     Courses, Compare, Help), golden to practice (a song, a course, For beginners, Pricing), lake for tools and guides, dusk for one part or one
     lesson, night for AI choir and About. `flip` mirrors it, for a page whose words need the other side. A section whose words are cream on it
     (dusk, night, a course) is also `.pp-on-night`. `at` is where the picture stands and the veil behind the words, as the kit's variables
     ('--dy:214;--mx:24%'), on a computer: a phone has the whole picture and a veil of its own. The dark theme is always the night. A page of dusk or night says so in
     section('sky', ...) as well, and its painting is asked for before its scripts (App\Support\Site\GamePreload). --}}
@props(['hour' => 'morning', 'flip' => false, 'at' => null])
<div class="pp-sky pp-sky-{{ $hour }}" aria-hidden="true" @if ($flip) data-flip @endif @if ($at !== null) style="{{ $at }}" @endif><i></i><i class="pp-tear"></i></div>
