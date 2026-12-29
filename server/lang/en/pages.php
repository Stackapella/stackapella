<?php

declare(strict_types=1);

// The server's public pages' own words (the frontend's markup says the rest), and the landing,
// pricing and help pages (the backend's, in the public pages' frame). Sentence case, plain
// words. Prices are filled in from config/billing.php, never written here.
return [
    'song' => [
        // A part in the song page's range chart, linking its part page (public/song.blade.php).
        'part_link' => 'Learn the :part part (:low to :high)',
        'title' => ':title Harmony: Learn Every Part',
        'description' => 'Learn :title in harmony, part by part (:parts): a guide voice sings each one with you, then you stack your own voices. Free in your browser.',
        'title_round' => ':title Round: Learn Every Part',
        'description_round' => 'Sing :title as a round for 2 to 4 voices: everyone sings the same tune, entering in turn. Hear each entry, learn yours, then stack your own voices. Free.',
        'description_satb' => 'Learn :title in SATB harmony, part by part: soprano, alto, tenor and bass, each sung with you by a guide voice. Then stack your own voices. Free.',
        'words' => 'Words: :who',
        'tune' => 'Tune: :who',
        // A song's versions (Hillel, 2026-11-18, "One song, US/UK switch"; site._song-versions): the switch's names, its
        // heading, each link's label, and the line naming the tune the shown one sings.
        // A language version's own name for its language ("English / Deutsch").
        'versions' => ['us' => 'US', 'uk' => 'UK', 'en' => 'English', 'de' => 'Deutsch'],
        'version' => [
            'heading' => 'Version',
            'label' => ':label version',
            'note' => ['uk' => 'As the UK sings it. Tune: :tune', 'us' => 'As the US sings it. Tune: :tune', 'other' => 'Tune: :tune'],
        ],
        // The song page's frame (views/public/song.blade.php).
        'eyebrow' => 'Songs',
        'listen' => 'Hear it',
        'listen_note' => 'The whole song, every part together.',
        'parts' => 'The parts',
        'range' => ':low to :high',
        'verse' => 'The first verse',
        'credits' => 'Credits',
        'start' => 'Learn this song',
        'start_note' => 'Opens in your browser, nothing to install.',
        'free' => 'Free',
        'free_account' => 'Free with an account',
        'difficulty' => ['beginner' => 'For beginners', 'intermediate' => 'A step up'],
        'crumb' => 'Where you are',
        'parts_lead' => 'Each part\'s lowest and highest note. Pick the one that sits where you sing comfortably.',
        'parts_hint' => 'Not sure which is yours? The app\'s range check suggests your part and key.',
        'range_row' => ':part, :low to :high',
        'more' => 'More songs to learn',
        'end_title' => 'Learn :title, part by part.',
        // Hillel's song page design (Danny Boy v2, "Responsive wrapping fixes"): the hero's actions, "Find your part" with
        // each part's one true tag, the words, and the story (App\Support\Pages\SongStories) with its contents and sources.
        'learn_part' => 'Learn the :part part',
        // The score in the hero's card (public/_song-score, docs/song-sheet-music-plan.md; Hillel's design, 2026-11-16).
        'score' => [
            'pick' => 'Which part do you sing?',
            'voicing' => ['satb' => 'SATB · :count parts', 'round' => 'Round · :count parts'],
            'bars_length' => ':count bars · :length',
            'preview_all' => '{2} Preview · both parts|{3} Preview · all three parts|{4} Preview · all four parts|[5,*] Preview · all :count parts',
            'preview_one' => 'Preview · :part only',
            'bars' => 'Bars :from to :to of :count',
            'bar' => 'Bar :from of :count',
            'prev' => 'The bars before',
            'next' => 'The next bars',
            'full' => 'Full score',
            'close' => 'Close',
            'download' => 'Download',
            'download_free' => 'free with an account',
            'files' => ['pdf' => 'PDF', 'parts' => 'Parts', 'musicxml' => 'MusicXML', 'midi' => 'MIDI'],
            'full_title' => ['satb' => ':title: free SATB sheet music', 'round' => ':title: free sheet music for the round', 'parts' => ':title: free sheet music in :count parts'],
            'kind' => ['satb' => 'SATB, a cappella', 'round' => 'A round for :count voices', 'parts' => ':count parts, a cappella'],
            // Whose harmony it is (SongCredit): ours, ours described, or the composer's or a book's, named as the song's credit does.
            'arranged' => 'Arranged by :who',
            'arrangement' => 'Arrangement: :who',
            'harmony' => 'Harmony: :who',
            'rights' => 'Words and tune: public domain. Arrangement: Stackapella (https://stackapella.com), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).',
            'rights_edition' => 'Words and tune: public domain. This edition: Stackapella (https://stackapella.com), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).',
            'alt' => 'The sheet music for :title: :kind, in :time, :bars. :ranges.',
            'alt_bars' => ':count bars',
            'alt_part' => ':part from :low to :high',
        ],
        // A song page's <title> and og:title, the longest that fits (SongPage::pageTitle; the SEO audit, 2026-11-13).
        'page_title' => ['full' => ':song: Harmony Parts, Lyrics and Meaning', 'short' => ':song: Harmony Parts and Lyrics', 'shortest' => ':song Harmony Parts'],
        'check_range' => 'Check my range',
        // How each part goes (was Find your part: the hero's player picks now, the song page review, 2026-11-13).
        'how' => 'How each part goes',
        'how_lead' => 'Each part\'s range on one scale, and where it goes in the words.',
        // Its key and tempo, one quiet line under How each part goes (SongPage::keyTempo).
        'key_tempo' => 'Key of :key · about :bpm beats a minute',
        'key_only' => 'Key of :key',
        'tempo_only' => 'About :bpm beats a minute',
        'changes_key' => 'changes key',
        'changes_metre' => 'changes time',
        'tag' => ['melody' => 'Melody', 'lowest' => 'Lowest part', 'smallest' => 'Smallest range', 'widest' => 'Widest range', 'harmony' => 'Harmony', 'tune' => 'The tune'],
        'practise' => 'Practice the :part part',
        'unsure' => 'Not sure which part?',
        // The way into Play along on this song (ChordPages::playLinks): a link on each instrument's name.
        'play_on' => 'Play it on :ukulele or :guitar, the chords over the words.',
        'play_ukulele' => 'ukulele',
        'play_guitar' => 'guitar',
        'words_heading' => 'The words',
        'meaning_show' => 'Show the meaning',
        // A long song's words fold after three stanzas (public._song-words).
        'all_verses' => 'Show all :count verses',
        'meaning_hide' => 'Hide the meaning',
        // Each part's guide voice, and the true ask where none is a real singer yet (Hillel: "asking the person to sing and
        // become the voice"; the landing's guide voices words: may be chosen, never promised).
        // The whole mix's credit (SongPage::mixCredit): each real voice by name, else the synthesized voices said.
        'mix_sung' => ':part sung by :name',
        'mix_synth' => 'Practice voices',
        'mix_rest_synth' => 'the other parts by the practice voice',
        'voice_real' => 'Real singer',
        'voice_generated' => 'Generated voice',
        // Hear yourself as a choir (docs/ai-voices-build-plan.md, phase 2, behind own_choir_teaser): its angle first, AI said once.
        // A Hanukkah song's page while it's Hanukkah's window: the choir guide.
        'hanukkah_guide' => 'Singing it with a choir this Hanukkah?',
        'hanukkah_guide_link' => 'Read our guide',
        'choir' => [
            'button' => 'Hear yourself as a choir',
            'soon' => 'Sing a song you know for 30 seconds, and hear every part of this arrangement in a voice like yours, made by AI.',
            // Beside the live link (own_choir).
            'free' => 'Your first one is free.',
            // Beside it on a Jewish song's page: the AI choir sings its words (2026-11-23).
            'own_words' => 'It sings the song\'s own words, respelled for singing.',
        ],
        // An AI part (docs/ai-voices-build-plan.md, behind ai_voices): the same words as the app's label (agreed with
        // the frontend, docs/decisions.md). `wanted` is the site's call to record it; `mix` is a part in the mix's credit.
        'ai' => [
            'tag' => 'AI voice',
            'credit' => 'AI voice, waiting for a real singer',
            'based_on' => 'AI voice based on :name\'s singing, with permission',
            'wanted' => 'Real singer wanted: be the voice',
            'mix' => ':part: AI voice',
            'mix_based_on' => ':part: AI voice based on :name\'s singing',
            // A part of a song in a singer's own voice (Hear yourself as a choir), on what they share.
            'mix_own' => ':part: AI voice, made from :name\'s singing',
            // A friend's part in a choir with friends whose name isn't shown (they left Show my name off).
            'a_friend' => 'a friend',
            'about' => 'About AI voices',
            // The small chip before a share page's who-sings line, when an AI voice is in it.
            'chip' => 'AI',
            // The ask under a song's parts when one is sung by AI (be_voice_note says "the app's own voice").
            'note' => 'Some parts are still waiting for a real singer. Sing one in the app and offer your take, and yours could be the voice others learn from, credited as you choose. For singers 18 and over.',
            // The part page's Be the voice card says the same with its age line apart, at its foot (be_voice_age).
            'why' => 'Some parts are still waiting for a real singer. Sing one in the app and offer your take, and yours could be the voice others learn from, credited as you choose.',
        ],
        'be_voice' => 'Be the voice: sing the :part',
        'be_voice_note' => 'Some parts are still sung by our practice voice. Sing one in the app and offer your take, and yours could be the voice others learn from, credited as you choose. For singers 18 and over.',
        // The part page's Be the voice card (Hillel's mockup, 2026-11-29): the note, then its age line apart at the card's foot.
        'be_voice_why' => 'Some parts are still sung by our practice voice. Sing one in the app and offer your take, and yours could be the voice others learn from, credited as you choose.',
        'be_voice_age' => 'For singers 18 and over.',
        'story' => [
            'heading' => 'The story of :song',
            'contents' => 'On this page',
            'facts' => 'At a glance',
            'fact' => ['words' => 'Words', 'tune' => 'Tune', 'tuneName' => 'Tune name', 'meter' => 'Meter', 'earliestPrinting' => 'Earliest known printing', 'language' => 'Language', 'origin' => 'Origin', 'occasion' => 'Sung at', 'alsoKnownAs' => 'Also known as', 'genre' => 'Kind of song'],
            'timeline' => 'Timeline',
            'sources' => 'Sources',
            'checked' => 'Checked against :count sources, :date.',
            'original' => 'See the original',
            'listen' => 'Hear it',
            'source_link' => 'Read it',
        ],
    ],
    // The shared harmony's own frame (views/public/harmony.blade.php; its other words are sharing.php).
    'harmony_page' => [
        'together' => 'Every part, together',
        'how_title' => 'Harmony, made by you',
        'how_lead' => 'Stack your own voices, one part at a time.',
        'steps' => [
            'learn' => ['title' => 'Learn a part', 'body' => 'A guide voice sings it first. Sing along, then on your own.'],
            'record' => ['title' => 'Record it', 'body' => 'Your take replaces the guide, exactly in time.'],
            'stack' => ['title' => 'Stack the next', 'body' => 'Sing the next part while you hear the ones before.'],
        ],
    ],
    'songs' => [
        // A round's note after its title in the A to Z, as the song file writes it ("Row, Row, Row Your Boat (round)").
        'round_note' => '(round)',
        // The credits of the songs' watercolors whose photo's licence asks for one wherever it's shown (CC BY), as
        // stories/paintings.json has them (SongPaintings).
        'painted' => [
            'are-you-sleeping' => 'Painted from a photo by AlSepPhoenix, CC BY 4.0',
            'come-thou-fount' => 'Painted from a photo by ECetc Church Photos, CC BY 4.0',
            'for-unto-us-a-child-is-born' => 'Painted from an engraving by J. Henshall after Thomas Hosmer Shepherd, Wellcome Collection, CC BY 4.0',
            'o-come-all-ye-faithful' => 'Painted from a wood engraving, Wellcome Collection, CC BY 4.0',
            'red-red-rose' => 'Painted from a photo by Юрий Д.К., CC BY 4.0',
            'shoshanat-yaakov' => 'Painted from Ludvig Messmann\'s watercolor, 1890, Göteborgs stadsmuseum, CC BY 4.0',
        ],
        // The songbook's title and meta, saying what people search for (the SEO audit, 2026-11-13).
        'title' => 'Songs to Learn in Harmony: Free SATB Parts',
        'description' => 'Carols, hymns, spirituals, rounds, folk and Jewish songs, each arranged in parts. Hear any part on its own, learn yours, then sing it with the others.',
        // Hillel's "Songbook page rebuild" (2026-11-11): the heading with its last words in the serif, the count in the eyebrow.
        'headline' => 'Songs to sing',
        'headline_em' => 'in harmony',
        'eyebrow_count' => 'The songbook · :count arrangements',
        'lead' => 'Choose a song, choose your part, and hear it alone or with the others. Every song is free to hear and practice with an account.',
        'search' => 'Search :count songs, try “Shenandoah”',
        'search_short' => 'Search :count songs',
        'search_label' => 'Search the songs by title',
        // "Coming up" (Hillel, 2026-11-12: "have the main songs page automatically highlight which section is coming up
        // next"): the festival card at the top while one is near (App\Support\Pages\Festivals, js/public/coming-up.js).
        'next' => [
            'label' => 'Coming up',
            'kick' => 'Coming up',
            'kick_on' => 'On now',
            'days' => '{1} Tomorrow|[2,*] In :count days',
            'tonight' => 'Tonight',
            'today' => 'Today',
            'start' => ':date',
            'start_evening' => 'From sundown, :date',
            'until' => 'Until :date',
            'learn' => 'Songs to learn in time',
            // While it's on.
            'learn_on' => 'Sing them this week',
            'also' => 'Also coming up:',
        ],
        'all_short' => 'All :count',
        // Whose watercolor a collection's small photo is, and the chip that opens the rest of the collections.
        'pictured' => 'Pictured: :song',
        'more_kinds' => ':count more',
        'more_kinds_label' => 'More kinds of song',
        'try' => 'Try it',
        'try_note' => 'Tap a part again to bring all of them back. Sing yours alone, then with the others.',
        // Under the score card (Hillel, 2026-11-18: staff notes by default): each staff's letter plays its part alone.
        'try_score_note' => 'Tap a letter to hear that part on its own, and again for all of them.',
        'collections_kick' => 'Collections',
        'collections' => 'Learn your part,',
        'collections_em' => 'then sing it together',
        'collections_note' => 'Free in your browser, no account needed to listen.',
        'for_choirs' => 'Directing a choir? Learning tracks for your singers',
        'kind' => ['satb' => 'SATB', 'round' => 'Round', 'parts' => ':count parts'],
        'index_search' => 'Search by title',
        'all_songs' => 'All songs',
        'other' => 'Other songs',
        'shown' => '{1} :count song|[2,*] :count songs',
        'none' => 'No song matches that. Try another word or another group.',
        'end_em' => 'and start.',
        'parts' => ':count parts',
        'eyebrow' => 'The songbook',
        'count' => ':count songs, every part free to learn.',
        'free_title' => 'Every song, free',
        // /songs in groups (SongCollections::grouped), and the row that jumps to them.
        'groups' => [
            'christmas' => 'Christmas', 'jewish-songs' => 'Jewish songs', 'rounds' => 'Rounds', 'spirituals' => 'Spirituals', 'hymns' => 'Hymns',
            'sea-shanties' => 'Sea shanties', 'folk-songs' => 'Folk songs', 'classical' => 'Classical and sacred', 'barbershop-songs' => 'Barbershop, parlor and stage', 'more' => 'More songs',
        ],
        'jump' => 'Song groups',
        // /songs as a sampler (App\Support\Pages\SongsHub): each collection's band and its way on, then every song.
        'start_round' => 'New to harmony? Start with a round',
        'season' => 'In season',
        'season_until' => 'Until :date',
        'index_kick' => 'Every song',
        'index' => 'A to Z',
        'index_lead' => 'Each one has its own page, with every part to hear and learn.',
        'play' => 'Play :title',
        'stop' => 'Stop :title',
        'open' => 'See the song',
        'end_title' => 'Pick a part',
        'end_body' => 'Free, in your browser. No account needed to start.',
    ],
    'gallery' => [
        'profile_title' => ':name on Stackapella',
        'profile_description' => '{0} :name sings harmony on Stackapella.|{1} A harmony :name sang every part of, on Stackapella.|[2,*] :count harmonies :name sang every part of, on Stackapella.',
        'explore_title' => 'Explore harmonies on Stackapella',
        'explore_description' => 'Harmonies people sang every part of themselves, one at a time.',
    ],

    // /ideas/<id> and /choirs/<song>: an idea waiting for voices, and a song's virtual choir.
    'sing_together' => [
        'idea_title' => ':title, a tune by :name',
        'idea_description' => '{0} A tune by :name, waiting for voices. Sing a part on Stackapella.|{1} A tune by :name, with one voice so far. Sing a part on Stackapella.|[2,*] A tune by :name, with :count voices so far. Sing a part on Stackapella.',
        'choir_title' => ':title, sung together',
        'choir_description' => '{0} Sing :title with singers everywhere, one voice at a time, on Stackapella.|{1} One singer has sung :title so far. Add your voice on Stackapella.|[2,*] :count singers have sung :title together. Add your voice on Stackapella.',
    ],

    'nav' => [
        // The header's language menu (LanguageMenu): its button's name, read with the language it's in.
        'language' => 'Language: :language',
        // The hero toggle's status line (designs/game-toggle: "Free play", not "Insert coin", since it's free to start).
        'game_idle' => 'Free play',
        'game_wake' => 'Press start',
        'game_on' => 'Game on',
        'songs' => 'Songs',
        'courses' => 'Courses',
        'tools' => 'Tools',
        'free_tools' => 'Free tools',
        'warmups' => 'Warm-ups',
        'intervals' => 'Intervals',
        'chords' => 'Chords',
        'voice_types' => 'Voice types',
        'note_chart' => 'Note frequencies',
        'for_choirs' => 'Choir directors',
        // The footer's Who it's for (Hillel, 2026-11-23): the home's paths, each to its page.
        'learners' => 'Learners',
        'singers' => 'Singers',
        'features' => 'Features',
        // The footer's one way to the audiences (Hillel, 2026-11-24): /for, the page for all three.
        'who_for' => 'Who it\'s for',
        'how' => 'How it works',
        'pricing' => 'Pricing',
        'help' => 'Help',
        'open_app' => 'Open the app',
        'footer_label' => 'More',
        'guides' => 'Guides',
        'about' => 'About',
        'whats_new' => 'What\'s new',
        'press' => 'Press',
        'open_source' => 'Open source',
        'selfhost' => 'Self-host',
        'integrations' => 'Integrations',
        'terms' => 'Terms',
        'privacy' => 'Privacy',
        'guidelines' => 'Community guidelines',
        // The DMCA page (the internal-link audit, 2026-11-13: nothing linked it); the footer keeps four a column, so the
        // community guidelines and the security policy are in every policy's "Our other policies" list instead.
        'copyright' => 'Copyright',
        'accessibility' => 'Accessibility',
        'contact' => 'Contact us',
        'contact_app' => 'Write to us',
        'email_us' => 'Email us',
        'tagline' => 'Harmony, made by you.',
        // The footer's line on the carols page while the carols are pushed (Hillel's redesign, 2026-11-10).
        'xmas' => 'Merry Christmas from all four parts.',
        'groups' => ['who' => 'Who it\'s for', 'learn' => 'Learn', 'reference' => 'Reference', 'product' => 'Product', 'help' => 'Help', 'company' => 'Company', 'legal' => 'Legal'],
        'social' => ['x' => 'Stackapella on X', 'bluesky' => 'Stackapella on Bluesky'],
        'rights' => '© :year Stackapella',
        // The licence's credit (LICENSE, 2): the author's name and Stackapella, never translated or changed.
        'credit' => 'Stackapella, by Hillel Coren',
        'menu' => 'Menu',
        'theme' => 'Switch between light and dark',
        // Language and appearance, the header's one pill (x-site.look-menu; Hillel, 2026-11-16: "combine the two
        // buttons"): its name (read with the current values after it), its groups and Light, Dark or Auto (the device's).
        'look' => 'Language and appearance',
        'look_language' => 'Language',
        'appearance' => 'Appearance',
        'light' => 'Light',
        'dark' => 'Dark',
        'auto' => 'Auto',
        'coming_soon' => 'Coming soon',
        'not_open' => 'Not open',
    ],

    // The legal pages' frame (their words are resources/legal/en).
    'legal' => [
        'contents' => 'Contents',
        // The heading a document's summary goes under (its own panel).
        'short' => 'The short version',
        'eyebrow' => 'The small print',
        'version' => 'Version :version',
        // The other policies, listed at the foot of each one.
        'others' => 'Our other policies',
    ],

    // The guides (/guides and each guide's frame; the guides' own words are resources/guides/en).
    'guides' => [
        'title' => 'Guides to singing harmony',
        'description' => 'Short guides: how to sing harmony, how to find your part, how to practice a choir part at home, and a round to start with.',
        'headline' => 'Guides',
        'lead' => 'Short, plain guides to singing harmony, each ending in a song to try.',
        'eyebrow' => 'Guides',
        // A guide's live demo in the shared slot, where its steps begin (site/_demo-section's kinds; the
        // guide view shows it in place of the song's player). Words checked by the courses lead.
        'demos' => [
            'practise-a-choir-part' => [
                'kind' => 'learn',
                'title' => 'Try it: learn a part',
                'lead' => 'Amazing Grace in four parts. Pick your part, hear the guide sing it over the others, slow it down, then take your turn while the others carry on.',
                'start' => 'Learn a part',
                'caption' => 'Amazing Grace, sung by the app\'s guide voices. In the app, it listens as you sing and shows which notes landed.',
            ],
            'singing-in-tune' => [
                'kind' => 'bullseye',
                'title' => 'Try it: match five notes',
                'lead' => 'The guide sings five notes, one at a time. Sing each one back and see where it landed: in the middle is in tune, above is sharp, below is flat. No mic? Pull a note in by ear instead.',
                'start' => 'Play Bullseye',
                'caption' => 'Lesson 1\'s game from Perfect your pitch. The mic opens only when you choose it, your pitch is worked out on this device, and nothing is recorded or sent.',
            ],
            'hold-your-part' => [
                'kind' => 'learn',
                'you' => 'alto',
                'title' => 'Try it: hold the alto',
                'lead' => 'Amazing Grace in four parts. Hear the guide sing the alto over the tune, then press Your turn: the alto goes quiet and everyone else carries on, tune included, for you to hold it.',
                'start' => 'Try the alto',
                'caption' => 'Amazing Grace, sung by the app\'s guide voices. In the app, it listens as you sing and shows which notes landed.',
            ],
        ],
        // The index (the redesign): one guide to start with, then the rest in groups.
        'featured' => 'how-to-sing-harmony',
        'featured_kick' => 'Start here',
        'read' => 'Read the guide',
        // What the list of guides ends with, and a guide that has an ending of its own (its words, its button), by guide.
        'end' => 'Read the guide. Then sing the song.',
        'end_start' => 'Start lesson one',
        'ends' => ['what-is-harmony' => ['You can sing it.', 'Try it in Stackapella']],
        'groups' => [
            ['The basics', ['what-is-harmony', 'how-to-hear-harmony', 'what-is-a-cappella', 'how-to-sing-a-cappella', 'satb-explained', 'choir-voicings', 'what-is-a-descant', 'find-your-voice-type']],
            ['Learn your part', ['find-your-part', 'find-your-starting-note', 'hold-your-part', 'practise-a-choir-part', 'a-round-for-beginners', 'sing-harmony-with-yourself', 'free-satb-learning-tracks']],
            ['Skills', ['ear-training', 'sight-reading-for-singers', 'singing-in-tune', 'how-to-sing-with-vibrato', 'breathing-basics', 'arranging-a-cappella', 'record-vocal-harmonies-at-home', 'vocal-percussion']],
            ['Singing together', ['how-to-blend-in-a-choir', 'how-to-run-a-sectional', 'how-to-start-an-a-cappella-group', 'barbershop-tags', 'choir-audition-tips', 'hanukkah-songs-for-choir', 'easy-christmas-carols-for-choir', 'messiah-sing-along', 'lent-and-easter-songs-for-choir']],
        ],
        // A panel of the four choir parts' usual ranges, each to hear (site._guide-ranges, js/public/guide-ranges.js),
        // after the section a guide names here.
        'ranges' => [
            'after' => ['satb-explained' => 'The four parts'],
            'title' => 'Hear each part\'s range',
            'lead' => 'Each one sings the part\'s usual range on "ah", from its lowest note to its highest.',
            'range' => ':low to :high',
            'play' => 'Play',
            'stop' => 'Stop',
            'more' => 'About the :part voice',
            'parts' => ['soprano' => 'Soprano', 'alto' => 'Alto', 'tenor' => 'Tenor', 'bass' => 'Bass'],
        ],
        // Its song's part pages, each a link, while they're open.
        'song_parts' => 'Hear each part of :song on its own',
        'part_link' => ':part part',
        // The singing test's page, one line after these guides' words, only while the test is on for everyone
        // (SitePages::singingTestLive).
        'singing_test' => [
            'guides' => ['singing-in-tune', 'find-your-voice-type'],
            'line' => 'Want to know how in tune you sing?',
            'link' => 'Take the singing test',
        ],
        'faq_title' => 'Questions',
        // A guide's questions (shown after its words, with FAQPage data for search).
        'faqs' => [
            // The Hanukkah guide (the courses lead's answers, 2026-11-12).
            'hanukkah-songs-for-choir' => [
                ['When is Hanukkah in 2026 and 2027?', 'In 2026 it begins at sundown on Friday 4 December and ends at nightfall on Saturday 12 December. In 2027 it begins at sundown on Friday 24 December and ends at nightfall on Saturday 1 January 2028. It\'s eight nights, with one more light each night. In both years the first night is a Friday, so the Hanukkah lights are lit before the Shabbat candles.'],
                ['What is Maoz Tzur about?', 'It\'s the Hebrew hymn sung after the Hanukkah lights are lit. Its first verse praises Hashem as the rock of salvation and asks for the Temple to be rebuilt; its fifth tells the Hanukkah story: the Greeks made the oil unclean, one jar was found, and eight days of praise were set.'],
                ['Can a choir sing these Hanukkah songs in parts?', 'Yes. Both are set in 2 to 4 parts, with the tune in the soprano. Start with the tune and the alto, then add the bass, and the tenor fills the middle. Each part has its own page to learn it by ear.'],
            ],
            // The Lent and Easter guide (2026-12-10; dates from the Revised Common Lectionary's 2027 tables).
            'lent-and-easter-songs-for-choir' => [
                ['When is Easter 2027?', 'Easter Day is Sunday March 28, 2027. Lent begins on Ash Wednesday, February 10, and Holy Week runs from Palm Sunday, March 21, with Good Friday on March 26. Most Orthodox churches keep Easter on May 2.'],
                ['What can a choir sing on Good Friday?', 'Were You There is the spiritual hymnals place on Good Friday, and every verse has the same tune, so a new choir can learn it in a few weeks. Ave verum corpus and Panis angelicus suit Maundy Thursday, the night before.'],
                ['Is Jesu, Joy of Man\'s Desiring Easter music?', 'No. It comes from a cantata Bach first performed on the feast of the Visitation, July 2, 1723. It\'s a lovely piece for any Sunday, but not an Easter one.'],
            ],
            'satb-explained' => [
                ['What do SSA and SSAA mean?', 'They name upper-voice parts the same way SATB does. SSA is three parts: first soprano, second soprano and alto. SSAA has four: two soprano parts and two alto parts. Women\'s, girls\' and children\'s choirs often sing them.'],
                ['What does TTBB mean?', 'Four lower-voice parts: first tenor, second tenor, baritone and bass (sometimes called first and second bass). Men\'s choirs often sing TTBB. Barbershop also has four parts, named tenor, lead, baritone and bass, with the tune in the lead, the second part from the top.'],
                ['What is divisi in choir music?', 'Divisi, Italian for "divided", means one section splits into two or more parts for a passage, marked "div." in the music. The section sings one part again where it says "unis.", short for unison.'],
                ['Where does a baritone sing in SATB?', 'There\'s no baritone part in SATB itself. Baritones usually sing bass, or tenor when the part doesn\'t go too high. Music for more parts sometimes splits the basses into baritone and bass.'],
                ['What does SATB a cappella mean?', 'The four parts sung by voices alone, with no instruments. "SATB with piano" or "with organ" means the same four parts with an accompaniment.'],
            ],
        ],
        'try' => 'Try it with a song',
        // Over the guide's own headings at the side (Hillel's 2026-12 site style).
        'in_this' => 'In this guide',
        // The small picture in "What is harmony": two lanes for each of the three ways it names (Hillel's drawings, 2026-12-24).
        'ways' => [
            ['Parallel', 'Follows the tune at the same distance.'],
            ['Holding', 'Stays on one note while the tune moves.'],
            ['Contrary', 'Goes down while the tune goes up.'],
        ],
        'ways_key' => 'In each pair the top lane is the tune and the lower lane is the harmony.',
        // How many guides each group on /guides holds.
        'group_count' => '{1} :count guide|[2,*] :count guides',
        'start' => 'Start this song',
        'song' => 'About the song',
        'next' => 'Next guides',
        'all' => 'All the guides',
    ],

    // Public profiles and Explore (views/public/profile, explore; behind the gallery): their frame.
    'gallery_page' => [
        'eyebrow' => 'The gallery',
        'harmonies' => '{0} No harmonies yet|{1} One harmony|[2,*] :count harmonies',
        'followers' => '{0} No followers|{1} One follower|[2,*] :count followers',
        'following' => ':count following',
        'sung_by' => 'Sung by :names',
        'likes' => '{0} No likes yet|{1} One like|[2,*] :count likes',
        'featured' => 'Featured',
        'open_part' => 'A part is open',
        'new' => 'New',
        'featured_tab' => 'Featured',
        'none' => 'Nothing here yet.',
        'open_app' => 'Follow and sing in the app',
        'tabs' => 'Show',
    ],

    // The pages a shared idea or a virtual choir links to (views/public/idea and choir): their frame.
    'together' => [
        'idea_eyebrow' => 'A tune, waiting for voices',
        'idea_complete' => 'Every part has a voice',
        'by' => 'A tune by :name',
        'parts' => 'The parts',
        'range' => ':low to :high',
        'open' => 'Open',
        'voices' => '{0} No voice yet|{1} One voice|[2,*] :count voices',
        'sing' => 'Sing a part',
        'sing_note' => 'Opens in the app. Anyone 18 or over can sing a part, and every voice is credited.',
        'sung_by' => 'Sung by',
        'choir_eyebrow' => 'The virtual choir',
        'listen' => 'Hear everyone together',
        'mixed' => 'Mixed :when',
        'join' => 'Add your voice',
        'join_note' => 'Opens in the app. Choose your part, sing along, and your voice joins the mix.',
        'song' => 'About the song',
        'more' => 'And more, who chose not to be named.',
    ],

    // The feature and "for" pages' own frame (views/site); their words are in lang/en/site.php.
    'site' => [
        // The five marketing pages' one closing band (docs/marketing-pages-cohesion-plan.md, piece 6; Hillel, 2026-11-14):
        // a line with its key phrase in colour, Start singing (lesson 1), a caption true of what it says, then the other
        // four pages with their counts (x-site.close-band, App\Support\Site\Explore).
        'close' => [
            'home' => ['title' => 'Sing', 'em' => 'your first note.'],
            'songs' => ['title' => 'Pick a part', 'em' => 'and start.', 'line' => 'Free, in your browser. Hear every song without an account.'],
            'courses' => ['title' => 'Not sure where to begin?', 'em' => 'Start with lesson 1.', 'line' => 'Try the first lesson of any course without an account.'],
            'tools' => ['title' => 'Tuned up?', 'em' => 'Now sing a part.', 'line' => 'Lesson 1 is free in your browser, with no account and nothing to install.'],
            'pricing' => ['title' => 'Free to learn.', 'em' => 'Plus to take it with you.', 'line' => 'Free, in your browser. No account needed to start.'],
        ],
        // The four hubs' hero (the design direction's "Hub hero"): the eyebrow with the page and its count, and the H1 on two
        // lines, its key phrase in colour (warm in calm, pink in game). Game words only where game says it its own way.
        'hub' => [
            'songs' => ['eyebrow' => 'Songbook · :count songs', 'game_eyebrow' => 'Song select · :count songs'],
            'courses' => ['eyebrow' => 'Courses · :count, all free', 'headline' => 'Free singing', 'headline_em' => 'courses', 'game_headline' => 'Course', 'game_headline_em' => 'select'],
            'tools' => ['eyebrow' => 'Tools · :count, all free', 'headline' => 'Free tools for', 'headline_em' => 'singers and musicians', 'group_meta' => '{1} 1 tool|[2,*] :count tools'],
        ],
        'explore' => [
            'title' => 'Explore Stackapella',
            'game' => 'Continue?',
            'home' => ['name' => 'Home', 'fact' => ':count voices: hear a song come together'],
            'songs' => ['name' => 'Songs', 'fact' => ':count songs to learn, part by part'],
            'courses' => ['name' => 'Courses', 'fact' => ':count courses, every one free'],
            'tools' => ['name' => 'Tools', 'fact' => ':count free tools, no account'],
            'pricing' => ['name' => 'Pricing', 'fact' => 'Free to learn, Plus to take it with you', 'readout' => 'Free'],
        ],
        // Every play control while it loads (js/public/play-state.js; Hillel: "make sure there is instant feedback if we
        // need to load for good UX"): said at once, a quiet hint after a few seconds, and a failure.
        'play_loading' => 'Loading...',
        'play_slow' => 'Still loading',
        'play_failed' => 'Couldn\'t play, tap to try again',
        'features' => 'What it does',
        'all_features' => 'Everything it does',
        'for' => 'Who it\'s for',
        'more' => 'More of what it does',
        'goes_with' => 'Goes well with',
        'how' => 'How it works',
        'see_plus' => 'See Plus',
        // A director starting their choir's group, on the directors page and Choir groups (the app's /groups?start=1).
        'group_start' => 'Start a choir group',
        'who_crumb' => 'Who it\'s for',
        'crumb' => 'Where you are',
        'works' => 'Works today',
        'on_the_way' => 'On the way',
        'on_the_way_lead' => 'Each one opens here when it\'s ready.',
        'all_soon' => 'All coming soon',
        'who' => 'Who it\'s for',
        'who_lead' => 'Pick the one that sounds like you.',
        'uses' => 'What you\'ll use',
        'fit_courses' => 'Courses that fit',
        'all_courses' => 'All courses',
        'also_for' => 'Also for',
        // The landing's choirs section ends with the "for" pages as one quiet row of chips (landing v2).
        'also_built_for' => 'Also built for',
        // The course pages (/courses): what each says around its own words (site.courses).
        'courses' => 'Courses',
        'course_card' => 'A free Stackapella course',
        'course_soon' => 'Coming soon, and free when it opens.',
        // A designed page's numbered notes (site/courses/_cites) and the list they point to.
        'cite' => 'Source :n',
        'sources' => 'Sources',
        'course_needs' => 'It needs listening the app doesn\'t do yet (:what), so it comes after the courses the app can already score.',
        'course_health' => 'Health first: short sessions, careful words, and stop if anything hurts.',
        'course_learn' => 'What you\'ll learn',
        'course_units' => 'The course, unit by unit',
        'course_size' => ':units units, :lessons lessons',
        'course_unit' => 'Unit :n',
        'course_stage' => 'Stage :n',
        'course_free' => 'Start here',
        'course_chip_free' => 'Free',
        // The chord builder's words (js/public/demos/chord-builder.js), for Songwriters and Create.
        'chord_builder' => [
            'chords_label' => 'The chords, a bar each',
            'pickup' => 'Pickup',
            'bar' => 'Bar :n',
            'chip_label' => ':where: :name, :numeral. Tap for another chord.',
            'play' => 'Play the line',
            'stop' => 'Stop',
            'singers' => 'Singers',
            'singers_now' => 'Now :n singers.',
            'reset' => 'Back to the arranger\'s chords',
            'ready' => 'Tap a chord to swap it, then hear the parts move.',
            'swapped' => ':where: :from to :to. Hear the parts move.',
            'still' => ['G', 'Em', 'G', 'C', 'D', 'Em', 'G', 'G', 'G'],
            'parts' => ['soprano' => 'The tune', 'alto' => 'Alto', 'tenor' => 'Tenor', 'bass' => 'Bass'],
            'lyric' => ['A-', 'maz-', 'ing', 'grace,', 'how', 'sweet', 'the', 'sound', 'that', 'saved', 'a', 'wretch', 'like', 'me.'],
        ],
        // The studio's controls on the four-voice mixer (components/site/mixer.blade.php, the Studio page).
        'studio_solo' => 'Solo',
        'studio_level' => 'Level',
        'studio_pan' => 'Pan',
        'studio_solo_label' => 'Solo :part',
        'studio_level_label' => ':part level',
        'studio_pan_label' => ':part, left to right',
        // Choir groups' demo (js/public/demos/choir-board.js): the director's view of one shared song, as
        // the app shows it (js/views/groups.js), with a made-up choir. Each member: name, part key or
        // null, how far they've got (none, started, recorded), and their pace through the week (0 or 1).
        'choir_demo' => [
            'assign' => 'Assign parts',
            'done' => 'Done',
            'part_for' => 'Part for :name',
            'no_part' => 'No part yet',
            'who_sings' => 'Who sings each part',
            'nobody' => 'Nobody yet',
            'nobody_yet' => 'Nobody has a part yet',
            'covered' => ':count of :total parts covered',
            'recorded' => ':count recorded',
            'no_one' => 'no :parts',
            'or' => ' or ',
            'status' => ['none' => 'Not started', 'started' => 'Learning', 'recorded' => 'Recorded'],
            'next' => 'Next day',
            'again' => 'Start the week again',
            'days' => ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
            'day_now' => ':day. :summary.',
            'rehearsal' => ':day, rehearsal tonight. :summary.',
            'gap' => 'Nobody has the :part yet: try Assign parts.',
            'assigned' => ':name now sings :part. :summary.',
            'unassigned' => ':name has no part now. :summary.',
            'private' => 'In your own group you see how far each singer has got, never their recordings or contact details.',
            'members' => [
                ['Ana', 'soprano', 'started', 0],
                ['Maya', 'soprano', 'none', 1],
                ['Ruth', 'alto', 'none', 1],
                ['Leo', 'tenor', 'none', 0],
                ['Sam', null, 'none', 1],
                ['Theo', null, 'none', 0],
            ],
        ],
        // A warm-up card (js/public/demos/warmup-card.js), for Vocal coaches: the warm-up builder's patterns,
        // speeds (warmup.js's SPEEDS) and climbs (half steps up, then back down).
        'warmup_demo' => [
            'pattern' => 'Pattern',
            'speed' => 'Speed',
            'climb' => 'Climbs',
            'patterns' => [
                ['five', 'Five-note scale', [0, 2, 4, 5, 7, 5, 4, 2, 0]],
                ['arpeggio', 'Arpeggio', [0, 4, 7, 12, 7, 4, 0]],
                ['octave', 'Octave scale', [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0]],
            ],
            'speeds' => [[66, 'Slow'], [84, 'Medium'], [104, 'Quick']],
            'climbs' => [[0, 'No'], [1, 'Up 1'], [3, 'Up 3']],
            'play' => 'Play the warm-up',
            'stop' => 'Stop',
            'ready' => 'Pick a pattern, then play it. In the app, each round is heard and then it\'s your student\'s turn.',
            'round' => 'Round :n of :total',
            'open' => 'Open it in the builder',
            'open_note' => 'Set its sound there, and send it as a link. No account needed.',
        ],
        // Learn a part's demo (js/public/demos/learn-part.js), for Learn a part and Choir singers.
        // Real voices' A/B (js/public/demos/real-voices.js): one part by the practice voice or a real singer.
        'voices_demo' => [
            'who' => 'Who sings the :part',
            'synth' => 'Practice voice',
            'real' => 'Real singer',
            'play' => 'Play the line',
            'stop' => 'Stop',
            'ready' => 'Press Play, then switch voices while it sings.',
            'synth_say' => 'The :part by the practice voice, which follows any key and speed.',
            'real_say' => 'The :part by a real singer, the voice the app plays for this part.',
            'missing' => 'The :part has no real singer yet, so the practice voice sings it.',
            'failed' => 'The real singer\'s voice didn\'t load just now, so the practice voice sings the :part. Try again in a moment.',
            'credit' => 'Sung by :name',
        ],
        'learn_demo' => [
            'part' => 'Your part',
            'speed' => 'Speed',
            'speeds' => [['1', '100%'], ['0.85', '85%'], ['0.7', '70%']],
            'mode_guide' => 'The guide sings it',
            'mode_you' => 'Your turn',
            'play' => 'Play the line',
            'stop' => 'Stop',
            'ready' => 'Pick your part, then play the line.',
            'guide' => ':part, sung by the guide over the others.',
            'you' => 'Your turn: the others carry on without :part. Sing it.',
        ],
        // Find your comfortable note (js/public/demos/comfortable-note.js), for Course and Beginners: the app's own
        // find-your-note card (js/public/voice-capture.js, Hillel's "one component per task"), its words the app's
        // (en.json capture.*), only foundSub said for the site. The mic opens only on the card's Start.
        'note_demo' => [
            'card' => [
                'start' => 'Start',
                'mic' => 'Your mic',
                'listening' => 'Sing any easy note',
                'listeningSub' => 'Like a long "oo". Any pitch is fine.',
                'hearing' => 'Finding your note...',
                'hearingSub' => 'Keep singing, let it settle. It\'s normal to wobble at first.',
                'holding' => 'Hold it right there',
                'holdingSub' => '{seconds}s to go, nice and steady',
                'found' => 'That\'s your comfortable note',
                'foundSub' => 'In the app, the lessons are built around {note}.',
                'subListening' => 'Listening',
                'subHearing' => 'Hearing you',
                'subSteady' => 'Steady',
                'subFound' => 'Your note',
                'lower' => 'Lower',
                'higher' => 'Higher',
                'zoomWide' => 'Wide',
                'zoomCloser' => 'Closer',
                'zoomLocked' => 'Locked',
                'tryAnother' => 'Try another note',
                'noMic' => 'No mic to listen with',
            ],
            'why_denied' => 'The mic wasn\'t allowed. Allow it in your browser\'s settings to try this.',
            'why_no_mic' => 'No mic was found on this device.',
            'why_unsupported' => 'This browser can\'t listen here. Try the app in Chrome, Safari or Firefox.',
            'private' => 'Heard on this device only: nothing is recorded or sent, and the mic closes when your note is found.',
        ],
        // The shared demo slot (components/site/demo.blade.php).
        'demo_press_start' => 'Press start',
        'demo_loading' => 'Loading the demo',
        'demo_failed' => 'The demo could not start. Reload the page to try again.',
        'course_chip_lessons' => ':n lessons',
        'course_hears' => 'What the app listens for',
        'course_safety' => 'Singing safely',
        'course_songs' => 'The songs',
        'course_today_kick' => 'Start here',
        'course_today_title' => 'New to singing harmony? Start here',
        'course_today_body' => 'Learn to sing harmony from your first note, in short lessons, with your notes lighting up as you hit them. In unit 7 you sing all four parts of Amazing Grace. Like every course, it\'s free.',
        'course_start' => 'Start the beginner course',
        'course_all' => 'All courses',
        'course_more' => 'More in :group',
        'course_count' => '{1} :count course|[2,*] :count courses',
        // A course once it's open (the plus_courses flag on and its status live in web/course/courses.json). Every course is
        // free (Hillel, 2026-11-06).
        'course_open' => 'Open now',
        'course_open_line' => 'Open now, and free.',
        'course_try' => 'Start the first lesson',
        // The courses page's first filter chip: every course ("Todos": site.json's All is the parts' "Todas").
        'courses_all' => 'All',
        'course_join_open' => 'Every course is free.',
        'course_join_note' => 'Try the first lesson without an account; a free account opens the rest.',
        // The coaches' page once coach sign-up opens (the coach_signup flag): the directory stays hidden.
        'coach_apply' => 'Apply to coach',
        'coach_signup_pill' => 'Sign-ups open',
        'coach_signup_line' => 'Coaches can apply and be approved now. Finding a coach in the app comes once there are enough of them.',
        'start' => 'Start singing',
        'start_note' => 'Free, in your browser. No account needed to start.',
        // The directors' and music teachers' pages, and arrivals from an outreach email (a known o- tag).
        'orgs_heading' => 'Running a whole organization?',
        'orgs_body' => 'Choirs, societies and school bodies can have a free year for every member.',
        'orgs_link' => 'See the offer for organizations',
        'partner_line' => 'Here from our email?',
        'partner_link' => 'See the offer for your organization',
        'final_title' => 'Your first voice is the hardest. Let\'s find it together.',
        'final_body' => 'Lesson 1 starts with one comfortable note.',
    ],

    'landing' => [
        'title' => 'Learn to Sing Harmony | Stackapella',
        'description' => 'Learn to sing harmony one part at a time: a guide voice sings your part with you, then you stack your own voices, exactly in time. Free in your browser.',
        'og_image_alt' => 'Stackapella: Harmony, made by you, on a torn paper card over a painted lake, night on one side and sunset on the other.',
        'headline' => 'Harmony,',
        'headline_em' => 'made by you.',
        // Free to learn, Plus for what you make (docs/pricing-plan.md): learning is what's free, so the line says so.
        'lead' => 'Learn a part, sing it over the others, and share a song where every voice is yours. Bring friends or your choir. It runs in your browser, and learning is free.',
        // Beside Start singing: scrolls to the hero's player and plays it (js/public/mixer.js, [data-hear]).
        'hear' => 'Hear four voices',
        // The film under the hero (pages/landing/_showreel.blade.php).
        'reel' => [
            'title' => 'See it in action',
            'label' => 'A short film of Stackapella: one voice learns its part, the others join, and the harmony is shared.',
            'play' => 'Play the film',
            'pause' => 'Pause the film',
            'sound_on' => 'Turn the sound on',
            'sound_off' => 'Turn the sound off',
            'captions' => 'English',
            // The captions toggle (Hillel, 2026-11-08: off unless asked for, so they never cover the film's own words).
            'cc' => 'CC',
            'captions_on' => 'Show captions',
            'captions_off' => 'Hide captions',
        ],
        'start' => 'Start singing',
        'start_free' => 'Start singing, it\'s free',
        // The app's promise on lesson 1's first step, word for word (the chord moment, onb1).
        // One quiet line under the promise while the carols are pushed (1 November to 26 December, Carols::promoted).
        'carols' => 'Learn your Christmas carol part before rehearsal',
        'chord_promise' => 'In about two minutes you\'ll hear your own voice in a chord.',
        'make' => 'Make your own',
        'start_note' => 'Free, in your browser. No account needed to start.',
        // The hero's player: the first line of a song, in four voices, each one switchable.
        'hero' => [
            // Said at once on a press while the voices are made or fetched (Hillel: "show instant feedback").
            'loading' => 'Getting the voices ready...',
            'title' => ':song · first line',
            // A player that plays the whole song (Landing::line without an end): its name alone.
            'title_whole' => ':song',
            'hint' => 'Press Play, then tap a part to hear it on its own.',
            'voices' => ':count voices',
            'play' => 'Play the harmony',
            'stop' => 'Stop',
            'you' => 'You',
            'your_part' => ':part, your part, louder',
            'parts_label' => 'Your part',
            'voice_switch' => ':part voice',
            // The row of chips under the voices: hear one part alone, or all of them (a singer: "on a phone, it was hard to
            // figure out how to change to listen to one part or another").
            'hear_lead' => 'Tap a part to hear it on its own',
            'hear' => 'Hear:',
            'hear_all' => 'All parts',
            'hear_only' => 'Hear the :part alone',
            // The row heard alone says what a second tap does; the small control at a row's end makes it your part.
            'hear_all_back' => 'Hear all the parts again',
            'mine' => 'My part',
            'mine_pick' => 'I sing this',
            'mine_label' => 'Make the :part your part',
            'alt' => ':song\'s first line, ":words", in four parts: the soprano sings the tune, with the alto, tenor and bass under it. Your part is the :you. Press a voice to take it out of the harmony or bring it back.',
            'alt_whole' => 'All of :song, from ":words", in its parts: the tune with the others under it. Your part is the :you. Press a voice to take it out of the harmony or bring it back.',
            // A song page's player, where nothing is yours until you pick it.
            'alt_open' => 'All of :song, from ":words", in its parts: the tune with the others under it. Tap a part to hear it on its own, and pick the one you sing.',
            'parts' => ['soprano' => 'Soprano', 'alto' => 'Alto', 'tenor' => 'Tenor', 'bass' => 'Bass'],
            'roles' => ['soprano' => 'The tune', 'alto' => 'Just under the tune', 'tenor' => 'Fills the chord', 'bass' => 'Holds the roots'],
        ],
        'steps_title' => 'Four voices, four steps to your own harmony.',
        'steps_lead' => 'Each part teaches you something. Sing the part that suits you, then stack more.',
        'steps_kick' => 'How it works',
        // The stepper's four radios, said to a screen reader (the 2026-11-15 redesign).
        'steps_pick' => 'The four steps',
        // Free courses and free tools, after how it works (pages/landing/_free).
        'free_courses_kick' => 'Free courses',
        'free_courses_title' => 'Every course is free.',
        // The beginner course's dark card (landing v2): the place to start, never "the free course" (every course is).
        'start_here' => 'Start here',
        // Hillel's newest landing design (2026-11-12): the Start here card as the courses page has it, the player's next step
        // and the tools as one line under the courses.
        'start_here_count' => 'Start here · :units units · :lessons lessons',
        'start_body' => 'The beginner course: from finding your comfortable note to singing all four parts of Amazing Grace.',
        'next_four' => 'That\'s four voices. The next four are yours.',
        'first_note' => 'Sing the first note',
        'free_tools_line' => 'Free tools, no account:',
        'try_lesson' => 'Try lesson 1',
        'free_courses_lead' => 'Short lessons with a guide voice, from your first note to vibrato and barbershop. Try the first lesson without an account.',
        'free_tools_kick' => 'Free tools',
        'free_tools_title' => 'Tools for every practice.',
        'free_tools_lead' => 'A tuner, a drone, a metronome and more, right in your browser, with no account.',
        'free_tools_all' => 'All free tools',
        'steps_more' => 'How it works, step by step',
        // The game skin's words (Hillel: "two skins for one app"): the same facts, arcade labels.
        'game' => [
            'live' => 'Live',
            'combo' => 'Combo',
            'caption' => 'The melody, sung in the real Sing lane. The dot is the voice, the gems are the notes.',
            'play' => 'Play the take',
            'pause' => 'Pause the take',
            // Opened in game mode, the take plays with no sound until a press (a browser starts sound only then).
            'sound' => 'Press for sound',
            'steps_title' => 'Select your voice',
            'reel_kick' => 'Attract mode',
            'who_kick' => 'Who it\'s for · solo or co-op',
            'plans_kick' => 'Select mode',
            'way_kick' => 'Now loading',
            'faq_kick' => 'How to play',
            'final_kick' => 'Press start',
            // PRESS START's words while the take gets ready (one line in the pixel face on a phone).
            'loading' => 'Loading voices...',
            // The other pages' game labels.
            'pricing_kick' => 'Select mode',
            'songs_kick' => 'Song select',
            'works' => 'Unlocked',
            'courses_kick' => 'Courses',
            'courses_title' => 'Bonus stages',
            // Solo or co-op, on each "for" page's chip (the mockup's tags).
            'solo' => 'Solo',
            'coop' => 'Co-op',
            // Stage select (the course's units, web/course/course.json) and High scores: the game skin only.
            'stage_kick' => 'The course',
            'stage_title' => 'Stage select',
            'stage_lead' => 'Short lessons, each one a stage. Earn up to three stars a lesson, collect XP to level up, and keep a weekly goal you choose.',
            'stage' => 'Stage :n',
            'lessons' => '{1} :count lesson|[2,*] :count lessons',
            'free' => 'Free',
            'badges' => ['Combo of 10', 'Weeks in a row', 'XP for every lesson'],
            'scores_kick' => 'Part leaderboards',
            'scores_title' => 'High scores',
            'scores_lead' => 'Every part of every song has its own board. Record a take in any key, at full speed, with the guide off, and your best score counts. Then challenge a friend to beat it.',
            'scores_points' => ['Friends always see your best', 'The worldwide board is your choice, for 18 and over', 'Scores count for a recording, not a practice run'],
            'friends' => 'Friends',
            'everyone' => 'Everyone',
            'board' => [['1st', 'Rosa', '94'], ['2nd', 'You', '87'], ['3rd', 'Dev', '84'], ['4th', 'Milo', '79'], ['5th', 'June', '71']],
            'new_best' => 'New best',
            'sample' => 'Sample board',
            'challenge' => 'Challenge a friend',
            'who_tags' => ['beginners' => 'solo', 'choir-singers' => 'coop', 'choir-directors' => 'coop', 'a-cappella' => 'coop', 'songwriters' => 'solo', 'instrumentalists' => 'solo', 'friends-and-family' => 'coop'],
        ],
        // The facts under the hero's player: short, true, each with a gem.
        'facts' => ['No account to start', 'Nothing to install', 'Every course, free', 'Every song, free to practice with an account'],
        'steps' => [
            'learn' => ['label' => 'Soprano · learn', 'title' => 'Start with the tune you know.', 'body' => 'Short lessons take you from finding your first note to holding a part on your own. Your notes light up as you hit them.', 'lesson' => 'Lesson 1 · Find your note', 'nice' => 'Nice!', 'points' => ['Every lesson is free', 'Stars and a weekly goal you choose', 'No music reading needed']],
            'voice' => ['label' => 'Alto · a real singer', 'title' => 'Learn your harmony from a real singer.', 'body' => 'A guide voice sings your part first. Listen, sing along, then sing it on your own.', 'listen' => 'Listen', 'along' => 'Sing along', 'alone' => 'On your own', 'singer' => 'Singer', 'you' => 'You'],
            'record' => ['label' => 'Tenor · record', 'title' => 'Record each part over the others, in time.', 'body' => 'Sing the next part while you hear the ones before. A quick timing check measures your headphones, so each take lands right where you sang it.', 'recording' => 'Recording the tenor', 'checked' => 'Timing checked'],
            'share' => ['label' => 'Bass · share', 'title' => 'Share the whole harmony.', 'body' => 'Polish it with one switch, then send a link anyone can open, or a short video with the words. Nothing is public until you share it.', 'every' => ':song, stacked', 'link' => 'Share a link', 'video' => 'Share a video'],
        ],
        // Got a tune in your head? (docs/your-tune-plan.md): shown as coming soon until it opens.
        'tune' => [
            'eyebrow' => 'Make your own',
            'title' => 'Got a tune in your head?',
            'lead' => 'Hum it or draw it, hear it harmonized, then share it as an idea that anyone can sing a part of.',
            'example' => 'An example: a four-bar tune, as hummed and harmonized.',
            'hear' => 'Hear it',
            'as_hummed' => 'As hummed',
            'harmonised' => 'Harmonized',
            'your_tune' => 'Your tune',
            'hummed' => 'Hummed',
            'suggested' => 'Suggested',
            'play' => 'Play it',
            'real_voices' => 'Real singers',
            'shared' => 'Shared as an idea',
            'open' => 'Open',
            'email' => 'Every part open for anyone to sing. You get an email when someone does.',
            'alt' => 'An example tune, four bars, first as hummed (one voice), then with the suggested alto, tenor and bass (four voices, sung by the practice voice).',
            'start' => 'Hum your tune',
            'steps' => [
                ['Hum it or draw it', 'Hum the tune into your phone, or draw it by dragging notes on a simple grid.'],
                ['Hear it harmonized', 'Stackapella writes an alto, tenor and bass under your tune, and sings all four.'],
                ['Share it as an idea', 'Anyone can sing a part of it, credited to you and to them. We\'ll email you when someone does. Free.'],
            ],
        ],
        // On the way: each item's label goes when its feature opens (config/site.php).
        'way_title' => 'On the way',
        'way_lead' => 'What we\'re building next. Each one opens here when it\'s ready.',
        'way_all' => 'See what\'s new',
        'way' => [
            'your-tune' => ['Hum a tune', 'Hum or draw a tune, hear it harmonized, and share it as an idea for real singers to sing.', 'Hum yours now'],
            'apps' => ['Apps for phone and desktop', 'Stackapella for iPhone, Android and your computer. Today it runs in your browser, and you can install it from there.', 'Get the app'],
            'gallery' => ['The gallery', 'Hear the harmonies singers chose to share, and follow the singers you like.', 'Explore the gallery'],
            'open-parts' => ['Open parts', 'Someone left the tenor open. Sing it, and finish their harmony.', 'Find an open part'],
            'virtual-choir' => ['The virtual choir', 'Add your voice to one big choir, song by song. Nobody hears your part alone.', 'Join a choir'],
            'leagues' => ['Leagues, and your friends\' leaderboard', 'A gentle weekly league with singers at your level, ranked by practice, not talent.', 'See the leagues'],
            'library' => ['Songs made by singers', 'Browse and search the songs people write and arrange in Stackapella.', 'Browse their songs'],
            'coach-directory' => ['Find a coach', 'Search for a vocal coach for a take review or a lesson. Today a coach shares their own link.', 'Find a coach'],
            'song-requests' => ['Song requests', 'Ask for a song, and vote for the ones you\'d like to sing next.', 'Request a song'],
        ],
        // Free to learn, Plus to work (Hillel, 2026-11-07: "it's free to learn to sing and become a better singer but we
        // charge to use the app in a more professional capacity"; docs/pricing-plan.md, top section). Code keeps `plus`.
        'plans_title' => 'Learning is free.',
        'plans_title_more' => 'Plus is for what you make.',
        'plans_free' => 'Free',
        'plans_free_note' => 'Free forever. No card.',
        'plans_free_includes' => 'What you get',
        'plans_free_for' => 'For every singer.',
        'plans_free_list' => ['Every course and every song, to learn', 'Record every part, and share it', ':free_storage for your recordings', 'Sing with friends, and choir groups'],
        // With own_choir (the marketing review, 2026-11-22): the free song on Free. Plus's own list is lang/en/plus.php
        // (App\Support\Site\PlusFeatures), every page's.
        'plans_free_choir' => 'Your first song sung by AI in a voice like yours, to play and share',
        'plans_plus' => 'Plus',
        'plans_month' => 'a month',
        'plans_plus_for' => 'To take it with you, and for what you make.',
        // Plus isn't the choir offer: learning tracks are their own thing (docs/choir-tracks-plan.md).
        // Beside the plans (Hillel, 2026-11-12: For choirs is led to from the pages a director reads).
        'plans_choirs' => 'For choir directors:',
        'plans_choirs_link' => 'every singer free, and learning tracks for your choir',
        'plans_get' => 'Get Plus',
        // Free's first line before the courses open (the plus_courses flag off, as in a fresh dev setup): every course is
        // free once they do (Hillel, 2026-11-06), and the list says so as one line.
        'plans_free_beginner' => 'The beginner course, from your first note to four-part harmony',
        'plans_paused' => 'Plus isn\'t open just yet. Everything free works now.',
        'plans_compare' => 'Compare the plans',
        'plans_yearly' => 'Yearly',
        'plans_monthly' => 'Monthly',
        'plans_save' => 'Save :percent%',
        'plans_billing' => 'How you pay',
        'plans_billed_year' => 'Billed :year once a year.',
        // The home card's line under the monthly price (the marketing review: the monthly price shown, the yearly beside it).
        'plans_or_year' => 'Or :year a year. Cancel any time.',
        'plans_billed_month' => 'Billed monthly. Cancel any time.',
        'plans_plus_includes' => 'Everything in Free, plus',
        'plans_soon' => 'Coming soon',
        // Help fill in the recordings (Hillel): a public harmony's parts may become the guide voices.
        'guide' => [
            'title' => 'Your voice could be the one others learn from.',
            'body' => 'Most songs start with a practice voice. Record a part in the app and offer your take: if we choose it, it\'s the voice everyone learns from, credited by name or anonymously, as you choose.',
            'points' => [
                'For singers 18 and over, with a short agreement when you offer, never before you record.',
                'Our team listens to every take offered, usually within a few days.',
                'A harmony you make public and say yes to featuring can be chosen too; untick it any time.',
            ],
            'more' => 'How guide voices work',
            'kick' => 'Guide voices',
            // The Share card beside it, as the app draws it (its words are the app's; this is the drawn link).
            'link' => 'stackapella.com/h/k29Pq',
        ],
        // Hillel: an app is no replacement for a real vocal coach; coaching in the app is behind its flag, so it's "soon".
        'coach_note' => 'No app can replace a real vocal coach. Only a person can hear everything and guide you.',
        // Make your own (the creator, built today): what it does now, never Hum a tune (still coming).
        'own' => [
            'kick' => 'Make your own',
            'title' => 'Got a tune in your head?',
            'body' => 'Sing your melody a line at a time, or write it note by note, and Stackapella writes the other parts to fit. Change any of them, then share it for friends to learn.',
            'points' => ['Sing it, and we find the notes and fit the words', 'Write it, with every note sounding as you place it', 'Or start from chords, and sing over a simple backing'],
        ],
        'stories_title' => 'From our first singers',
        'faq_title' => 'Questions',
        'faq_lead' => 'Short answers. More in Help.',
        'faq_more' => 'Read the help guide',
        'faq_open' => 'Show the answer',
        'faq' => [
            'mic' => ['Do I need a good microphone?', 'No. The mic in your phone or laptop is fine to start. Headphones matter more than the mic.'],
            'headphones' => ['Do I need headphones?', 'For recording a part over the others, yes: with headphones on, the other parts stay out of your new take. Wired ones keep the timing tightest. Bluetooth works too, after a quick timing check.'],
            'iphone' => ['Does it work on iPhone?', 'Yes, in Safari 16.4 or newer. Add it to your home screen (Share, then Add to Home Screen) and it opens like an app. It doesn\'t have the songs you sang in Safari: sign in there and they come along.'],
            'privacy' => ['Who hears my recordings?', 'Only you, until you choose. Your singing stays on your device until you save it to your account or share it, and a shared harmony can be heard only by people with its link. If you make a song public, its parts may become guide voices for other singers, credited to you; making it private again stops that.'],
            'guide' => ['Can my voice become a guide voice?', 'Yes, if you\'d like it to. Most songs start with a practice voice. Record a part in the app and offer your take: our team listens to each one, and if we choose yours, it becomes the voice everyone learns from, credited by name or anonymously. A harmony you make public and say yes to featuring can be chosen too. Both are for singers 18 and over.'],
            'coach' => ['Can an app replace a vocal coach?', 'No. No app can replace a real vocal coach. Only a person can hear everything and guide you. Stackapella is for practicing between lessons, or for starting out.'],
            'free' => ['Is it really free?', 'Yes. Every course and every song is free to learn, with no card and no time limit. Plus, :price_month a month or :price_year a year, is only for what you make.'],
            'read_music' => ['Do I need to read music?', 'No. You learn each part by ear from a guide voice, with the notes drawn as shapes you can follow.'],
            'instruments' => ['Can I add an instrument?', 'Yes. Singing comes first here, but any part can be an instrument: record a ukulele, a guitar or a beatbox in the studio, name the part, and stack it with the voices.'],
        ],
        // Once Stackapella is open source (the open_source flag): one more question, and a line after
        // the privacy answer.
        'faq_open_source' => ['Is Stackapella open source?', 'Yes. Its code is open source under the Attribution Assurance License: read it, run it on your own server or build on it. The songs and the course are shared too, under CC BY-SA 4.0; only the singers\' recorded voices aren\'t.'],
        'faq_privacy_check' => 'The code is open source, so you can check this yourself.',
        // Shown only to people who came from mudeo (App\Support\Pages\MudeoArrival): a line at the
        // top, and a short letter after the hero.
        'mudeo' => [
            'eyebrow' => 'For mudeo singers',
            'title' => 'mudeo is now Stackapella',
            'body' => [
                'If you made harmony videos on mudeo, this is what it grew into. It\'s audio only now, so every part lines up exactly in time, and there are lessons and guide voices to help you learn each part.',
                'mudeo accounts and videos didn\'t move over, so you start fresh here. If you\'d like a copy of your mudeo videos, write to contact@stackapella.com.',
            ],
            'signature' => 'The Stackapella team',
            'banner' => 'Welcome, mudeo singer. Stackapella is mudeo, rebuilt for sound.',
            'banner_link' => 'What changed',
        ],
        'final_title' => 'Your first voice is the hardest. Let\'s find it together.',
        'final_body' => 'Lesson 1 starts with one comfortable note. No account needed.',
    ],

    'pricing' => [
        // The courses (docs/plus-courses-plan.md), all free since 2026-11-06: most are open, the rest coming. No dates,
        // and no counts written in.
        'courses_eyebrow' => 'Courses',
        'courses_title' => 'Every course, free',
        'courses_count' => '{1} :count course|[2,*] :count courses',
        'courses_lead' => 'Deeper courses for your voice, built on the same short lessons as the beginner course, and every one is free.',
        'courses_free' => 'Try the first lesson without an account; a free account opens the rest.',
        'courses_coach' => 'Courses get you started; a coach takes you further.',
        'title' => 'Pricing',
        // The hero's eyebrow (the five-pages direction: the page, then what it holds).
        'eyebrow' => 'Pricing · Free and Plus',
        'meta_title' => 'Stackapella pricing: free to learn, Plus to take it with you',
        'description' => 'Every course and song is free to learn. :plus_sentence',
        'headline' => 'Learning is free. Plus is for what you make.',
        'free' => 'Free',
        'plus' => 'Plus',
        'plus_story' => 'For working with what you make: unlimited parts on your own songs, grid videos in HD, every mix to download, more storage, stems, and unlimited private arrangements.',
        'free_price' => 'Free forever',
        'per_month' => ':amount a month',
        'per_year' => ':amount a year',
        'yearly_as_monthly' => ':monthly a month, :yearly billed yearly',
        'or_monthly' => 'or :amount monthly',
        'tax_included' => 'Tax included.',
        'tax_added' => 'Tax is added where it applies.',
        'start_free' => 'Start singing',
        'currency' => 'Prices in',
        'currencies' => ['usd' => 'US dollars', 'eur' => 'euros', 'gbp' => 'pounds'],
        'compare' => 'Free and Plus, side by side',
        'only_different' => 'Only what\'s different',
        // Under Plus's button while checkout is open; the same words as the monthly line's.
        'cancel_any_time' => 'Cancel any time.',
        'feature' => 'What you get',
        'yes' => 'Yes',
        'no' => 'No',
        'unlimited' => 'Unlimited',
        'rows' => [
            'songs' => ['Every song in the library', 'With a free account', 'Yes'],
            'preview' => ['Hear any song before you start', 'Yes', 'Yes'],
            'course' => ['Every course, every lesson', 'With a free account', 'Yes'],
            'workout' => ['Today\'s workout', 'Unlimited', 'Unlimited'],
            'report' => ['The report on every take, with your history', 'Yes', 'Yes'],
            'projects' => ['Saved songs', ':free', ':plus'],
            // Only while part_limit is on (InfoPagesController adds it to Make and keep).
            'parts' => ['Parts on each song of your own', ':free', ':plus'],
            'storage' => ['Storage for recordings', ':free', ':plus'],
            'singers' => ['Friends singing on one of your songs', ':free', ':plus'],
            'wav' => ['Download your mixes, MP3 or WAV', 'Your first 3 songs', 'Every song'],
            'stems' => ['Export each part on its own', 'Raw takes via Download my data', 'Yes'],
            'share' => ['Share links and share videos', 'Yes', 'Yes'],
            // The grid video (docs/plus-value-plan.md, feature 4).
            'video' => ['Grid videos of your songs, every part on screen', '720p, with our mark', 'HD, with no mark'],
            // Fly the Song's, only while it's open and flights are shared (InfoPagesController adds them after the grid video).
            'flight_video' => ['A video of your flight in Fly the Song', 'Your first one', 'Every flight'],
            'flight_friends' => ['Friends singing with your flight, free for them', 'No', 'Yes'],
            'badge' => ['A Plus badge by your name on the songs you share', 'No', 'Yes'],
            // Only while a feature is in early access (InfoPagesController adds it to Make and keep).
            'early' => ['New features before everyone', 'No', 'Yes'],
            'templates' => ['Private or unlisted arrangements of your own', ':free', ':plus'],
            'guides' => ['Your own voice as a song\'s guide', 'Yes', 'Yes'],
            'groups' => ['Choir groups (18 and over)', 'Yes', 'Yes'],
            'coaching' => ['Buy take reviews and lessons from coaches', 'Yes', 'Yes'],
        ],
        'groups' => ['learn' => 'Learn', 'make' => 'Make and keep', 'share' => 'Share and export', 'others' => 'With others'],
        'yes' => 'Yes',
        'no' => 'No',
        'currency_label' => 'Prices in',
        'small_print' => [
            'Plus renews each month or year until you cancel, which you can do online at any time.',
            'The bin never counts toward storage.',
            'Coaches set their own prices for reviews and lessons.',
        ],
        // /pricing, the approved blueprint kept short (Hillel, 2026-11-23; Saul: "radically shorter and simpler"): a lede, a
        // note under each plan's button, the choir callout, a short glossary, the rows people decide on.
        'lede' => 'Every course and every song is free to learn. Plus is for singers who record a lot or keep their arrangements private.',
        'free_note' => 'Lesson 1 needs no account. A free account opens the rest.',
        'plus_note' => 'Opens the app. Cancel online any time.',
        'choir_callout' => 'Leading a choir? Your singers join free, and your first song\'s learning tracks are on us.',
        'choir_link' => 'See how choir groups work',
        // While choir_seats is on (now the flat choir plans, Hillel 2026-11-28), under the callout: the two plans' prices
        // in the visitor's currency (App\Support\Site\ChoirPlans), the trial and how a choir can pay.
        'plans_price' => 'Choir 25, up to 25 singers, not counting you: :choir25_price a year. Choir 60, up to 60: :choir60_price a year. Larger choirs: ask us.',
        // Under the Plus cards while choir_seats is on: choir groups are their own plans, not Plus.
        'plans_choirs_pointer' => 'Running a choir? Choir plans from :choir25_price a year.',
        'plans_free' => 'Free for the whole choir until 14 days after its first rehearsal, for at least 30 days and at most 60, with no card. Pay by card, invoice or purchase order.',
        'compare_short' => 'The difference, in short',
        // Yes and no in the comparison, said in words (Hillel's drawings, 2026-12-24).
        'included' => 'Included',
        'not_included' => 'Not included',
        'compare_all' => 'See every detail',
        'courses_browse' => 'Browse all courses',
        'glossary_title' => 'Words on this page',
        'glossary_red' => 'on this page', // the title's phrase in red, as it stands in the title in each language
        'glossary' => [
            ['Each part on its own (stems)', 'Every voice of your song as a separate audio file, so you can balance or edit them yourself.'],
            ['WAV', 'Full-quality audio, the kind music software works with.'],
            ['Private arrangement', 'Your own version of a song that only you, or people you share it with, can open.'],
            ['Choir group', 'A space where a leader shares songs and gives each singer a part. For singers 18 and over.'],
        ],
        // First among the questions: the one everyone asks.
        'faq_free' => ['Is it really free?', 'Yes. Every course and every song is free to learn, with no card and no time limit. Plus is only for what you make.'],
        'faq_title' => 'Questions',
        'faq' => [
            ['If I stop Plus, do I lose what I made?', 'No. Nothing is deleted, and you can still play and share all of it. If your recordings are over the free storage, clear some space before you record more.'],
            ['Can I share what I make?', 'Yes, anywhere, including monetized videos, credited "Arranged by Stackapella". The songs are in the public domain.'],
            ['I lead a choir. What does it cost?', 'Nothing for you or your singers: choir groups are free. We also make learning tracks of a choir\'s own songs, and your first song is free. See the page for choir directors.'],
        ],
        // Shared private arrangements need everyone's own Plus (the plus_private switch, Hillel 2026-11-17): a row in
        // With others and a question, shown only while it's on. The same words as the app's Plus sheet.
        'private_row' => ['Sharing a private arrangement with other singers', 'No', 'Yes, with Plus for each singer'],
        // Hear yourself as a choir's download, while own_choir is on (Hillel, 2026-11-21: "if they want to download it they need to subscribe to plus").
        // Joined to the choir question while own_choir and choir_seats are both on (decisions, 2026-11-21).
        'faq_seat_choir' => 'A choir plan covers singing with the group, not songs sung by AI.',
        // Joined to "Can I share what I make?" while own_choir is on.
        'faq_share_choir' => 'A song sung by AI says so wherever you share it.',
        // Last among the questions while ai_optional is on (docs/ai-optional-plan.md).
        'faq_ai' => ['Do I have to use AI?', 'No. AI features are a choice in Settings. With them off, you hear real singers and our practice voice, and nothing uses AI. Only Plus\'s AI choir songs need them on.'],
        'choir_row' => ['Download a song in a voice like yours', 'No', 'Yes'],
        // How many songs in your own voice (Hillel delegated, 2026-11-21: 60 minutes a month with Plus, one free song per email).
        'choir_songs_row' => ['Your own AI choir, sung in a voice like yours', 'Your first choir, once', ':plus_minutes minutes a month'],
        'faq_private' => ['Can I share a private arrangement?', 'Yes, with Plus. Once a private arrangement has a link or other singers on it, everyone in it needs their own Plus, you too. On your own, one private arrangement stays free. Choir groups are covered by their leader\'s Plus, and finished mixes and videos stay free to hear.'],
        // Once Stackapella is open source (the open_source flag).
        'faq_selfhost' => ['Can I run it myself?', 'Yes. Stackapella is open source, so you can run it on your own server with every Plus feature, free. Most singers don\'t need to: stackapella.com is free to start.'],
    ],

    'coaches' => [
        'title' => 'Find a singing coach',
        'description' => 'Approved singing coaches who review your recordings and teach live lessons, by voice type, style and language.',
        'headline' => 'Find a singing coach',
        'lead' => 'Approved coaches who review your recordings and teach, by voice type, style and language.',
        'featured' => 'Featured',
        'from' => 'From :price',
        'none' => 'No coaches to show yet.',
    ],
    // A coach's page (/coach/<handle>) and the directory's cards.
    'coach' => [
        'eyebrow' => 'Voice coach',
        'new' => 'New coach',
        'rating' => ':average from :count ratings|:average from :count ratings',
        'voices' => 'Voice types',
        'styles' => 'Styles',
        'languages' => 'Languages',
        'offers' => 'What :name offers',
        'kinds' => ['review' => 'Take review', 'package' => 'Monthly coaching', 'lesson' => 'Live lesson'],
        'turnaround' => 'Back within :days days',
        'duration' => ':minutes minutes',
        'per_month' => ':count reviews a month',
        'max' => 'Up to :seconds seconds',
        'packs' => 'Exercise packs',
        'ratings' => 'What singers say',
        'stars' => ':stars of 5 stars',
        'reply' => ':name replied',
        'start' => 'Work with :name',
        'start_note' => 'Opens in the app, where you choose and pay.',
        'gone' => 'This coach isn\'t here',
        'gone_body' => 'They may have stopped coaching here, or the link may be old.',
    ],
    'help' => [
        'title' => 'Help',
        'meta_title' => 'Stackapella help: mic, headphones, timing, iPhone',
        'description' => 'Fixes for the common problems: a silent mic, parts out of time, headphones, and installing on iPhone.',
        'headline' => 'Help',
        'lead' => 'How to use Stackapella, step by step, and the fixes for what comes up most.',
        'contact_link' => 'Contact us',
        'contact_email' => 'Or write to :email.',
        'back' => 'All help',
        'eyebrow' => 'User guide',
        'groups' => ['start' => 'Start here', 'learn' => 'Learn', 'make' => 'Make', 'share' => 'Share', 'account' => 'Your account', 'fixes' => 'Fixes'],
        'path' => 'Start here',
        'most' => 'What comes up most',
        'browse' => 'Browse by topic',
        'stuck' => 'Still stuck?',
        'stuck_line' => 'Tell us what you tried: it sends the details we need, like your browser and your last timing check.',
        // What every page of the guide ends with.
        'end' => ['title' => 'Sing your first lesson.', 'line' => 'There\'s nothing to download, and you don\'t need an account to start.'],
        'stuck_body' => 'Tell us what you tried: it sends the details we need, like your browser and your last timing check. Or write to :email.',
        'path_lead' => 'New to Stackapella? These three take you from opening the app to your first stack.',
        'contents' => 'Contents',
        'on_this_page' => 'On this page',
        'search' => 'Search the guide',
        'search_placeholder' => 'Search the guide, like "timing" or "key"',
        'search_short' => 'Search the guide',
        'search_none' => 'Nothing found. Try another word, or browse the contents.',
        'search_loading' => 'Searching',
        'search_count' => [':count result', ':count results'],
        'prev' => 'Previous',
        'next' => 'Next',
        'pager' => 'More of the guide',
        'shot_open' => ':alt (opens the full-size picture)',
        'pages' => [
            // The questions support hears most, each answered as the app does it today, with where to go next.
            'troubleshooting' => [
                'title' => 'Troubleshooting',
                'summary' => 'The questions that come up most: the mic, sound, headphones, timing, the iPhone, a Chromebook, installing, offline and sign-in links.',
                'sections' => [
                    ['The browser won\'t let me use the mic', [
                        'When the mic is blocked, we say **The mic is blocked for Stackapella**, show the steps for your own browser, and try again by ourselves the moment it\'s allowed.',
                        'Chrome: click the icon at the far left of the address bar and turn on **Microphone**. Edge: click the lock, then **Permissions for this site**, and set **Microphone** to **Allow**. Firefox: click the crossed-out microphone in the address bar, then the × next to **Blocked**, and choose **Allow** when it asks again.',
                        'Safari on a Mac: choose **Safari**, then **Settings**, then **Websites**, then **Microphone**, and set stackapella.com to **Allow**. Safari on iPhone: tap the page menu at the edge of the address bar, then **Website Settings**, and set **Microphone** to **Allow**.',
                        'A Mac and Windows have a switch of their own too: on a Mac, System Settings, then Privacy & Security, then Microphone, and turn your browser on there; in Windows, Settings, then Privacy & security, then Microphone, and turn on **Microphone access** and **Let desktop apps access your microphone**.',
                        'Inside another app\'s browser, like Instagram\'s or Facebook\'s, the mic often can\'t work. Open the link in Safari or Chrome.',
                        ['links' => [['guide' => 'mic']]],
                    ]],
                    ['It can\'t hear me, or only very quietly', [
                        'In Your comfortable note, the first lesson, a few seconds of nothing brings up **No sound from** your mic, or that we hear it only very quietly, with a level meter, the **Microphone** to pick, and **Things to check**.',
                        'Pick the mic you sing into, and check it isn\'t muted: a switch on a headset, or your computer\'s sound settings. Turn your computer\'s input level up.',
                        'With an audio interface: plug the mic into input 1, because a browser hears the first input. Turn that input\'s gain up until its light flickers when you sing, and turn on 48V phantom power for a condenser mic.',
                        'On a Mac with the lid closed, the built-in mic hears nothing: pick another.',
                        'If a take in the studio comes out silent, we say so. Pick another mic, then record again.',
                        ['links' => [['guide' => 'mic', 'at' => 'the-quick-mic-check'], ['app' => '/learn/1-comfortable', 'label' => 'Open lesson 1']]],
                    ]],
                    ['Headphones, Bluetooth or speakers?', [
                        'Wear headphones to record. The other parts play while you record so you can sing along, and headphones keep them out of your take.',
                        'On speakers, the mic hears the other parts too, and they end up in your take like an echo. We record your mic as it is, with the browser\'s echo removal off, so your voice isn\'t changed. In the course, choose **No headphones**, and the sound under your voice rests while you sing.',
                        'Wired headphones keep the timing tightest. Bluetooth works, but adds a delay that can change while you sing: run a timing check first, and check it often. A wireless mic, like AirPods used as one, changes its delay too.',
                        ['links' => [['guide' => 'headphones', 'at' => 'before-you-record'], ['guide' => 'timing', 'at' => 'run-a-timing-check']]],
                    ]],
                    ['My part sounds late or early', [
                        'Every phone, computer and pair of headphones adds a small delay. The timing check measures yours, so each part lands where you sang it. We ask for it the first time you record with a mic, and again when you change headphones or mics.',
                        'To run it again, open a song in the studio, then **Microphone and timing**: in the More menu on a phone, or the mic at the top on a bigger screen.',
                        'One take still off? After a take in Sing, nudge it earlier or later by ear, or let us line it up for you. In the studio, tap a part to open its row: the minus and plus beside **Timing** move it 10 ms at a time.',
                        'Drifting more as the song goes on? That\'s usually Bluetooth: switch to wired headphones, or run the check before each take.',
                        ['links' => [['guide' => 'timing'], ['guide' => 'timing', 'at' => 'nudge-one-take']]],
                    ]],
                    ['On an iPhone', [
                        'Use Safari 16.4 or newer. For reminders, add Stackapella to your home screen: Share, then Add to Home Screen. It doesn\'t have the songs you sang in Safari: sign in there and they come along.',
                        'Keep the phone unlocked while you record. A call, a locked screen or another app stops the take, and we keep it up to that moment.',
                        'The mic won\'t start? Another app may be using it, like a call or a voice note. Close it. If it still won\'t start, close Safari completely, by swiping it away, and open it again.',
                        'Hear nothing at all? Turn the volume up with the side buttons, and switch Silent mode off.',
                        'If takes seem out of time, try turning off Low Power Mode, then run the timing check again.',
                        ['links' => [['guide' => 'iphone']]],
                    ]],
                    ['On a Chromebook', [
                        'Stackapella runs in Chrome on a Chromebook as on any computer. Allow the mic as you would in Chrome, then install it from Chrome to open it from your launcher.',
                        'If the mic is allowed but silent, check the Chromebook\'s own microphone access is on, in its settings under privacy.',
                        ['links' => [['guide' => 'install', 'at' => 'on-a-computer']]],
                    ]],
                    ['Installing the app', [
                        'Stackapella runs in your browser and installs from it: on a computer or Android, the **Install** button on the home page; on an iPhone, Share, then Add to Home Screen.',
                        'Installed, it opens like an app and updates itself: when a new version is ready, we say so.',
                        ['links' => [['guide' => 'install']]],
                    ]],
                    ['A song won\'t open offline', [
                        'The app opens without a connection once you\'ve opened it online on that device. The seven free songs come with it, and your own songs are kept on the device, so they open offline too.',
                        'A song from your account, like any other library song or one your choir shares, needs a connection the first time you start it. After that, it opens offline.',
                        'A real singer\'s guide voice is saved on your device the first time it plays, so after that it plays offline too. If one can\'t load, that part uses our practice voice, and the real singer is tried again when you\'re back online.',
                        'The course, Sing and the studio work offline, Export too. Sharing, signing in, choir groups, Plus, Storage, reminders and sending a message to us need a connection: each says so if you\'re offline. Your work stays on the device, and goes to your account when you\'re back.',
                    ]],
                    ['The code in the sign-up email', [
                        'Signing up with a password sends you an email with a six-digit code. Type it on the page where you signed up, and you carry on from there. The link in the email works too, but it may open in another browser, without what you\'ve sung so far.',
                        'Nothing after a few minutes? Check your spam folder, then tap **Send it again**. Only the newest email works.',
                        'Five wrong tries end a code: tap **Send it again** for a new one, or open the link. They last 24 hours, and once you\'ve used one, the other stops working.',
                        'No code in the email? It says what to do instead: you may already have an account.',
                    ]],
                    ['A sign-in link has expired', [
                        'A sign-in link works for 15 minutes, and only once. An old one says **This link has expired**: tap **Send a new link**. One already used says **This link was already used**: sign in again.',
                        'Accepting an invite sends the link to your email. Nothing after a minute? Check your spam folder, then tap **Send it again**.',
                        ['links' => [['app' => '/signin', 'label' => 'Sign in']]],
                    ]],
                ],
            ],
            'mic' => [
                'title' => 'The mic isn\'t working',
                'summary' => 'No sound, a silent take, or the browser won\'t ask for the mic.',
                // Why the mic won't start and how to allow it on each device come first, from the app's
                // own mic dialog (App\Support\Site\MicHelp); then these.
                'why' => 'Why the mic won\'t start',
                'sections' => [
                    ['The quick mic check', [
                        'The first time something needs your mic, we ask you to **Check your mic**: sing or hum a few notes at your normal volume, and watch the level move. Pick another mic from the list if it\'s the wrong one.',
                        'When we hear you, it says **Sounds good**: tap **Continue**.',
                        'If we can\'t hear anything from your mic, we say so and offer the others to try. If we hear it only very quietly, turn up its gain (the knob on an audio interface), or sing closer.',
                        '**Skip** if you\'d rather go straight on.',
                    ]],
                    ['Pick the right mic', [
                        'In the studio, open Microphone and timing (in the More menu on a phone, or the mic at the top on a bigger screen), and pick the mic you sing into. Watch the level move when you speak.',
                        'On a Mac with the lid closed, the built-in mic hears nothing: pick another.',
                        'Check the mic isn\'t muted on the headset or in your system\'s sound settings.',
                    ]],
                    ['A silent or very quiet take', [
                        'If a take comes out silent, the app says so. Pick another mic, then record again.',
                        'Sing a little closer to the mic, and keep the input level out of the red.',
                    ]],
                ],
            ],
            'headphones' => [
                'title' => 'Headphones',
                'summary' => 'Why to wear them, and which kind keeps the timing tightest.',
                'sections' => [
                    [
                        'Why headphones',
                        [
                            'While you record, the other parts play so you can sing along. With headphones on, they stay out of your new recording.',
                            'Without headphones, the mic hears the other parts too, and the report on your take can\'t be as fair.',
                        ],
                    ],
                    [
                        'Wired or Bluetooth',
                        [
                            'Wired headphones keep the timing tightest.',
                            'Bluetooth works, but adds a delay that can change while you sing, so run a timing check first and check it often.',
                            'Wireless mics, like AirPods used as a mic, change their delay too. Wired headphones with a built-in mic are the best of both.',
                        ],
                    ],
                    [
                        'Before you record',
                        [
                            'Before the first take of a session, we ask you to **Put your headphones on**. Choose **Wired** or **Bluetooth**.',
                            'Bluetooth says **Needs timing check** until you\'ve measured it with this mic, and we run the check before your take. Then it\'s **Ready**.',
                            'Tap **Start recording**. **Don\'t ask again** stops the question on this device, and **Not now** goes back without recording. In Sing and the course, **No headphones** takes the place of **Not now**: you record anyway, with the other parts softer or resting.',
                        ],
                    ],
                    [
                        'New headphones?',
                        [
                            'When you switch headphones or mics, the app offers a timing check again. Take it: each pair has its own delay.',
                        ],
                    ],
                ],
            ],
            'timing' => [
                'title' => 'Parts out of time',
                'summary' => 'Your part sounds early or late against the others.',
                'sections' => [
                    [
                        'What the delay is',
                        [
                            'Every phone, computer and pair of headphones adds a small delay between what you hear and what the mic records. Left alone, a new part lands a little late.',
                            'The timing check measures your delay, so each part lands exactly where you sang it. We remember it for that mic on this device.',
                        ],
                    ],
                    [
                        'Run a timing check',
                        [
                            'The first time you record with a mic, we ask for a timing check before the take. It takes about 10 seconds.',
                            'To run it again, open the song in the studio, then Microphone and timing (in the More menu on a phone, or the mic button at the top on a bigger screen). Tap "Check timing", or "Check again" if you\'ve checked before.',
                            'Check the microphone is the one you sing into, and that its level shows it\'s hearing you.',
                            'Say what you\'ll record with: "Speakers", "Wired headphones" or "Bluetooth". With speakers, turn the volume up in a quiet room, headphones off. With headphones, hold one earbud or ear cup right against the mic.',
                            'Tap "Start the check". You\'ll hear a few clicks, then your delay. You only need it once for each setup.',
                            'If it says "We couldn\'t hear the chirps", check the right mic is picked, turn the volume up, and try again.',
                        ],
                    ],
                    [
                        'If you skip it',
                        [
                            '"Skip and use an estimate" uses the browser\'s own guess. It\'s often close, but not exact.',
                            'A score can go on a leaderboard only after a timing check.',
                        ],
                    ],
                    [
                        'Nudge one take',
                        [
                            'After a take in Sing, tap "Nudge timing". Slide left to move your take earlier, or right to move it later, then play it against the others.',
                            'For a song\'s part, tap "Line it up for me": we listen for where you came in on each note and move the take to match. If you were already in time, we say so.',
                            'In the studio, tap a part to open it, then use the minus and plus beside Timing to move it 10 ms at a time. "As recorded" puts it back.',
                        ],
                    ],
                    [
                        'Still drifting?',
                        [
                            'Bluetooth headphones can change their delay as you sing. Switch to wired headphones, or run the timing check again before each take.',
                        ],
                    ],
                ],
            ],
            'guides' => [
                'title' => 'Your voice as a guide',
                'summary' => 'How a take you offer, or a song you make public, can become the voice others learn from, and how to stop it.',
                'sections' => [
                    ['Offer a take', [
                        'Some parts still play our practice voice. Record one in the app, and once your take is saved to your account, offer it. A short agreement comes then, never before: it\'s unpaid, only your own voice, and for singers 18 and over.',
                        'Our team listens to every take offered, usually within a few days, and Your offered voices shows where yours is. If we choose it, it\'s the voice everyone learns that part from, credited by name or anonymously, as you chose.',
                    ]],
                    ['What it means', [
                        'Most songs start with a practice voice, and real singers join them part by part. When you share a harmony and tick "Stackapella may feature it on our X and Bluesky", it becomes public, and we may choose your part as the voice everyone learns from: other singers learning the same song can sing along with you.',
                        ['text' => 'Until a real singer records a part, it may have an AI voice for now, always marked as AI. [About AI voices](/about/ai-voices)', 'flag' => 'ai_voices'],
                        'It\'s always credited to you, by your profile\'s name. We choose which voices are used. Public harmonies are for singers 18 and over.',
                        'A harmony you only share by link, without that tick, is never used: only the people you send it to can find it.',
                    ]],
                    ['Friends who sang on it', [
                        'Everyone who sang on a song agrees before it\'s public. If a friend takes their yes back, the song stops being public and its parts stop being guides. Its share link still works for anyone who has it, and you can ask again.',
                    ]],
                    ['How to stop it', [
                        'Open Share on the song, tap "Use that link", and untick featuring. Its parts stop being used as guide voices.',
                        'Or stop sharing it: open Share, tap "Use that link", then "Stop sharing". Its parts stop being used as guide voices straight away.',
                        'Deleting your account does the same for all your songs.',
                    ]],
                ],
            ],
            'iphone' => [
                'title' => 'The app on iPhone',
                'summary' => 'Add it to your home screen, and bring your songs along.',
                'sections' => [
                    ['Add it to your home screen', [
                        'Open Stackapella in Safari, tap Share, then Add to Home Screen, then Add.',
                        'Open it from the new icon on your home screen. It has no browser bar in the way, and it\'s where reminders work.',
                    ]],
                    ['Why it matters', [
                        'The app on your home screen is kept apart from Safari. It doesn\'t have the songs you sang in Safari: sign in there and they come along. No account yet? Make a free one in Safari first, where your songs are.',
                        'Safari can clear a website\'s storage after 7 days without a visit, and songs that are only on your phone could go with it. A free account keeps a copy of them. Your recordings go up once you\'ve confirmed your email.',
                    ]],
                    ['Recording on iPhone', [
                        'Use Safari 16.4 or newer. Wear headphones, and keep the phone unlocked while you record.',
                        'If a call or another app interrupts a take, the take is kept up to that moment.',
                    ]],
                ],
            ],
            'install' => [
                'title' => 'Installing the app',
                'summary' => 'Put Stackapella on your home screen or desktop, on Android, a computer or a Mac.',
                'sections' => [
                    [
                        'Why install it',
                        [
                            'Stackapella runs in your browser, and there\'s no app store to find it in. You install it from the browser instead.',
                            'Installed, it opens like an app, with no browser bar in the way.',
                            'In Chrome or Edge, an installed app\'s storage is less likely to be cleared. Only a free account keeps a copy of your songs. Your recordings go up once you\'ve confirmed your email.',
                        ],
                    ],
                    [
                        'On Android',
                        [
                            'Open Stackapella in Chrome. On the home page, the "Install Stackapella" card has an Install button: tap it, then confirm.',
                            'No card? Open Chrome\'s menu (the three dots), choose Add to Home screen, then Install.',
                            'Open it from the new icon on your home screen.',
                        ],
                    ],
                    [
                        'On a computer',
                        [
                            'In Chrome or Edge, the same card on the home page has an Install button. Choose it, then confirm in the browser\'s own box.',
                            'Or look for the install icon at the end of the address bar.',
                            'In Safari on a Mac, choose File, then Add to Dock. It doesn\'t have the songs you sang in Safari: sign in there and they come along.',
                            'Then open Stackapella from your apps or your Dock, like any other app.',
                        ],
                    ],
                    [
                        'On iPhone and iPad',
                        [
                            'Safari has no install button: open Stackapella in Safari, tap Share, then Add to Home Screen. The page about the app on iPhone has the details, and why it matters more there.',
                        ],
                    ],
                    [
                        'The install card',
                        [
                            'Before you\'ve recorded anything, the card is a plain offer, and "Not now" hides it for good on that device.',
                            'Once you have songs kept only on this device, it says "Your songs are only on this device". "Not now" then hides it for two weeks.',
                            'It goes away once the app is installed. If you never see it, your browser may not offer installing: try Chrome or Edge.',
                        ],
                    ],
                    [
                        'Updates',
                        [
                            'The installed app updates itself. When a new version is ready, we say so: tap Refresh.',
                        ],
                    ],
                ],
            ],
            'getting-started' => [
                'title' => 'Getting started',
                'summary' => 'Open the app, sing your first lesson, then record a harmony one part at a time.',
                'sections' => [
                    ['Open the app', [
                        'Stackapella runs in your browser. There\'s nothing to download, and you don\'t need an account to start.',
                        'Tap **Open the app** at the top of this site.',
                        'Later, you can install it so it opens like an app. The page about installing the app says how.',
                    ]],
                    ['The home', [
                        'The course comes first, with **Start singing**. It teaches harmony from your very first note.',
                        'Under it is **Fly the Song**, the singing game, then **Your songs**: everything of yours, newest first, with **New song** as its first card. Then the songs to learn, under **Hear a harmony first** on your first visit and **Song library** after that.',
                        'Every song card has a **Play** at the top right of its picture, to hear it before you open it.',
                        'After your first week, Home adds **Explore**: more to try, in groups. **Practice** has warm-ups and the free tools, **Sing and share** more ways to sing, and **Lead** starting a choir group, or **Also try**. Each tile says in a line what it does.',
                        ['shot' => 'getting-started--home', 'alt' => 'The home on a first visit: the course with its four parts, Start singing and I already sing, then the top of Fly the Song\'s card.'],
                    ]],
                    ['Your first lesson', [
                        'Tap **Start singing**. Lesson 1, "Your comfortable note", opens straight away and tells you what\'s coming: hum a comfortable note, hold it gently, then see and hear it.',
                        'Tap **Turn on my mic**. A line under the button says your voice stays on your device. Allow the mic when your browser asks.',
                        'Sing any easy note, like a long "oo", and hold it for a couple of seconds. A ring closes around a dot as we hear you.',
                        'Then it says **That\'s your note.** and names it. **Try another note** starts over. Tap **Finish** to hear it in a chord and see the parts that may suit you, then **Next lesson**. Without an account, it asks you to make a free one first, which keeps your note and your place.',
                        'Can\'t sing now? Once the lesson is listening, tap **Skip for now** at the top.',
                        ['shot' => 'getting-started--first-note', 'alt' => 'Lesson 1, your note found: A3 inside a gold ring, Mic is working, That\'s your note, then Finish and Try another note.'],
                        ['tip' => 'If the mic won\'t start, we show you how to fix it on your device. The page about the mic has the same steps.'],
                    ], 'steps' => true],
                    ['Choose a song', [
                        'Tap a song in the library to open it: what it\'s about, its level, key and tempo, and who wrote and sang it. **What you\'ll hear** says who sings each part, a real singer or our practice voice, for example, and where a song can be sung by fewer singers, **How many parts?** picks 2, 3 or 4. **Hear it** plays the whole song and **Sing it** starts you singing; on a computer, each says what it does when you point at it. **More ways** holds the rest: **Line by line** where the song has it, **Take it with you** for a learning track to play anywhere (your first song free with an account, then Plus), and **Edit a copy** to change your own copy in the creator.',
                        '**Sing it** begins with those parts. Once we know your range, Sing opens on a part for you and says which: as a new singer, the melody, in your own octave; once you\'ve recorded parts of your own, the part that fits your range best. If we don\'t know your range yet, Sing asks **Which part is yours?**.',
                        'The song joins **Your songs**: the free plan keeps 3, and songs the course opens don\'t count.',
                        ['shot' => 'getting-started--song', 'alt' => 'Amazing Grace\'s sheet before it starts: what it\'s about, its details and credits, What you\'ll hear, How many parts?, Hear it and Sing it, and More ways.'],
                    ], 'steps' => true],
                    ['Choose how to sing', [
                        'We ask **How do you want to sing?**, with three choices that each start at once: **Part by part** teaches you one part, a phrase at a time, then records it (best for a song that\'s new to you); **The whole song** is your part straight through, with the others (best when you know it); **Open in the studio** gives you every part as a track to record and mix yourself. The one you used last says **Last time**. Tick **Use this every time** to go straight in next time; you can still switch.',
                        'If Sing hasn\'t picked your part, **Which part is yours?** comes next. **Best for you** marks the one your range check suggests. You can change both any time.',
                        'The page on learning a part in Sing has the rest.',
                    ]],
                    ['Headphones and the timing check', [
                        'Before you record, we ask you to **Put your headphones on**, so the other parts stay out of your recording. Choose **Wired** or **Bluetooth**, then tap **Start recording**.',
                        'The first time you record on a device, a quick mic check comes first: say something or hum. The first time you record with a mic, we measure its delay, so your part lines up exactly. Say what you\'ll record with, then tap **Start the check**. It takes about 10 seconds.',
                        'The page on parts out of time explains the check, and what to do if it can\'t hear the chirps.',
                    ]],
                    ['Record your first part', [
                        'In **Part by part**, go through **Listen**, **Sing along**, **On your own** and **By heart**, or tap **Skip to record**.',
                        'At **Record**, tap the button with your part\'s name, for example **Record the Alto**.',
                        'A bar of clicks counts you in. Sing along with the others. The take stops by itself just after the song ends, or tap **Stop and keep** sooner.',
                        'We show how it went, for example **Close: 77% on pitch**, with your take among the parts. Tap **Hear it with the others** to listen.',
                        ['shot' => 'getting-started--recorded', 'alt' => 'Just after recording the Alto: Close, 77% on pitch, then Sing again, Share and Record the Soprano next.'],
                    ], 'steps' => true],
                    ['The next part, over the first', [
                        'Tap the button with the next part\'s name, for example **Record the Soprano next**. While you record it, you hear the part you just sang, with the guides for the rest.',
                        'Keep going until every part is yours. We say **Every part is you!**, and **Share** sends it to friends (signed in). Sharing your harmony has the details.',
                        'Not happy with a take? **Record again** sings it over. The studio page covers takes, fixing one phrase, trimming and the mixer.',
                    ]],
                ],
            ],
            'your-voice' => [
                'title' => 'Find your voice and the course',
                'summary' => 'Your comfortable note, the course map, lessons and stars, your range and badges, and what\'s free.',
                'sections' => [
                    ['The course', [
                        'The course teaches harmony from the start, in short lessons with a guide voice. Its units build on each other, from your first note to every part of a song.',
                        'It leads the home. Before your first lesson, tap **Start singing**. After that, the home shows your next lesson with **Continue lesson** (or **Continue**), and **Course map** opens the whole course.',
                        'Every course is free, on singing skills, harmony and styles, from **Vibrato** and **Perfect your pitch** to **Barbershop and tags** and **Yodeling**. Try a course\'s first lesson without an account; a free account opens the rest.',
                    ]],
                    ['Find your note', [
                        'Lesson 1 finds the note that\'s easy for your voice. The exercises after it start from there.',
                        'If it asks, **Tap anywhere to start listening**, then sing any easy note, like a long "oo", and hold it. A dot fills as we hear you, and we say **Nice and steady**. **Try another note** starts over.',
                        'Hold it for a couple of seconds, and we say **That\'s your note.** The lesson\'s end shows your comfortable note and a first estimate of your easy range, and **Sing my note again** starts it over.',
                        'Nothing heard for a few seconds? We say **No sound from** your mic (or that we hear it only very quietly, so turn up its gain), with its level, the **Microphone** to pick, and **Things to check**: the input it\'s plugged into, the gain, 48V phantom power for a condenser mic, and that it isn\'t muted. Fix it, then try again.',
                        'Can\'t sing right now? **Skip for now** goes on without it (or **Skip, I\'ll set up my mic later** when there\'s no sound). The exercises start from a typical note until you find your own.',
                        ['shot' => 'your-voice--note', 'alt' => 'Finding your note: Sing an easy "oo" and hold it, a ring closing around a half-filled dot, Hold it, and Nice and steady.'],
                    ]],
                    ['The course map', [
                        'Tap **Course map** on the home. Each unit is a card, and the one you\'re in is open, with its lessons as circles: a tick once you\'ve sung one, and a play mark on your next one. Tap a lesson, then **Start lesson** (or **Sing it again**). A unit ends with a challenge.',
                        'A unit opens once you\'ve sung every lesson in the one before, or sooner with enough stars. A closed unit says which unit to finish, like **Opens as you finish unit 2**.',
                        'At the top are your next lesson, with **Start lesson**, and **Today\'s workout**. Under them, **This week** shows the days you sang, with your **Goal**: 2, 3 or 5 days a week. Your level and XP are on **Your voice**. Signed in, **Remind me on my practice days** sets up reminders.',
                        '**Today\'s workout** is five to eight minutes made for you: a warm-up, one thing to work on, and a quick review. Tap **Start workout**.',
                        ['shot' => 'your-voice--map', 'alt' => 'The course map: your next lesson, Hold a note, with Start lesson, then unit 2, Steady notes, with its four lessons on a path and their names under it.'],
                    ]],
                    ['A lesson', [
                        'A lesson is a few short steps, one at a time, counted at the top, like **1 of 3**. Tap **Continue** after each, and **Finish** at the end. A step you sing waits until you\'ve sung it once (**Skip** goes past it).',
                        'Each note is a brick as long as the note, with its word inside, and the notes scroll past as you sing. In a step to try, the music waits for you, one note at a time: the note fills only while you\'re on it, and if you\'re off we say **Slide up** or **Come down**. **Skip this note** appears if one won\'t come.',
                        'A step to sing is scored: sing it through, and we listen.',
                        'Some steps open a real song: tap **Open it in Sing**, sing in it for a little while, then come back.',
                        'A record step opens a song to record your part: tap **Record it in Sing**, record, come back, then tap **Check my recording**.',
                        'Some lessons in the first three units end with a short piece of a real song. It never counts toward your stars, and **Skip** goes straight to the lesson\'s end. Sing it well, and the lesson\'s end may offer the whole song, line by line, at most once a day (learning a song takes a free account).',
                        ['tip' => 'No headphones? Choose **No headphones** when we ask. The sound underneath then rests while you sing, so the mic hears only you.'],
                    ]],
                    ['Your first week', [
                        'From day 2, the end of the day\'s first lesson can play your chord again, built on the note you found, and say how many of its 5 seconds you held in tune, beside day one.',
                        'From day 4, once you can hold your note in a chord, you\'re offered your first harmony line: the alto\'s opening of Michael, Row the Boat Ashore, sung over the tune.',
                        'On day 7 you can hear day one\'s note beside today\'s, kept only on your device.',
                        'Signed in, the end of your first session offers **Add tomorrow to my calendar**: a calendar entry for tomorrow at about the same time, with a link to your next lesson.',
                        'When you come back that week, Home\'s Today line picks one thing for you: the lesson you stopped in, from where you stopped; else your last song\'s next phrase; else the day\'s workout.',
                    ]],
                    ['Stars and XP', [
                        'A lesson\'s end shows the measure, like **82% on pitch**, and up to 3 stars: 1 for singing it through, 2 for 70% or more on pitch, and 3 for 90% or more. Prefer the measure alone? Turn off **Stars and badges** in Settings.',
                        'If we couldn\'t hear you clearly, there are no stars this time, and nothing is lost. Try again somewhere quieter, a little closer to the mic.',
                        'A lesson\'s end shows the unit\'s lessons, ticked as you sing them: **Sing again** on this lesson\'s row replays it, for more stars until you have 3. **Next lesson** goes on, and **Back to the course** opens the course map. Some lessons end with a **Did you know?** card: a fact about singing, with its source.',
                        'Lessons and workouts earn XP, which raises your level. There\'s a most for each day, and your stars still count after it.',
                        ['shot' => 'your-voice--stars', 'alt' => 'The end of a lesson: your result (how much was on pitch, with two stars), Up next with Next lesson and Back to the course, then the unit\'s lessons with Sing again on this one.'],
                    ]],
                    ['Your voice', [
                        'On the course map, tap **Your voice** at the top right: once we know your range, it says which, like **Your voice · Alto**. On a bigger screen, the home has it at the side too, as **Range, badges and history**.',
                        '**Your range** shows the notes you sing on a keyboard, with your comfortable note marked. It fills in as you sing the course\'s first lessons, or a range check. **Measure again** (or **Measure your range**) runs a range check, and **Change it** (or **Choose it**) lets you pick a voice or set your lowest and highest notes.',
                        'It also says which part your range suits, like "That suits an alto part.", with a button to find songs with that part. It\'s a starting point, not a label: sing any part you like.',
                        ['shot' => 'your-voice--voice', 'alt' => 'Your voice: your range and the part it suits, your range lit on a keyboard beside each part\'s, then your lowest, highest and most comfortable notes.'],
                    ]],
                    ['Check your range', [
                        '**Check my range** is where you choose your part, and in Sing under your part\'s name. **Find your range** asks for your **Lowest note**, then your **Highest note**: sing each on "ah" and hold it until it says **Got it**, then tap **Next**. **Try again** sings that note again.',
                        'We show your range and how each part fits. The page on your part and key has the details.',
                    ]],
                    ['Badges', [
                        '**Badges** on Your voice shows how many you\'ve earned, the newest with their names, and the next ones within reach. **See all** opens every badge: the ones you\'ve earned with their date, the rest with a line saying what each is for and, where it counts, how far you\'ve got.',
                    ]],
                    ['What\'s free', [
                        'Learning is free: every course, and every song in the library with a free account.',
                        'Today\'s workout as often as you like.',
                        '**Your history** on Your voice: how much of each take was on pitch over time, which way you tend to lean, and recent highlights. Without an account, it shows a sample.',
                        'Plus adds unlimited parts on your own songs, learning tracks of every song to take with you, every mix to download, more storage, stems, and unlimited private arrangements. Plus and billing has the price.',
                    ]],
                ],
            ],
            'learn-a-part' => [
                'title' => 'Learn a part in Sing',
                'summary' => 'Learn your part a phrase at a time, or sing the whole song with the others, then record it.',
                'sections' => [
                    ['Open Sing', [
                        'Start a song from the home, and Sing opens on it. In the studio, tap **Sing** at the top, or tap a part\'s name and then **Learn it in Sing**.',
                        'The first time, choose **Part by part**, **The whole song** or **Open in the studio**, then your part, unless Sing has picked one for you.',
                        'At the top are the song\'s title, your part\'s name and **Settings**, at the right. Tap your part\'s name to switch part, choose who sings your guide, **Check my range**, or change how you sing. On a phone, your part is the first row in **Settings**.',
                        'The page on your part and key covers guide voices, the key and the speed.',
                    ]],
                    ['Part by part', [
                        '**Listen**: hear your part on its own, a phrase at a time, until the tune feels familiar.',
                        '**Sing along**: sing quietly with your guide, a phrase at a time. The others come in to help.',
                        '**On your own**: hear a phrase, then sing it back with the others while your guide is off. The top turns your part\'s color and says **Your turn**.',
                        '**By heart**: sing the whole part three times with the others while your guide fades away: quieter, then just the first note of each line, then no guide and no words.',
                        '**Record**: record your part from the start, with the others singing.',
                        ['shot' => 'learn-a-part--steps', 'alt' => 'Learning the Alto, step 2 of 5: the five steps, Sing along with its big button, and the phrases with the first one ticked.'],
                    ], 'steps' => true],
                    ['The phrases', [
                        'Under the step, **Phrases** lists your part line by line, with how many you\'ve heard, like **1/4 heard**. A phrase you haven\'t practiced yet says which note it starts on.',
                        'The big button plays the phrase you\'re on for this step, like **Sing along with phrase 2**; on a bigger screen, Play does it. Between plays, **Phrase 2 · ready** shows its first note big: tap the note to hear it.',
                        'Tap any other phrase to go to it. Each says how often you\'ve practiced it.',
                        'When a step is done, go on to the next one, for example **Next: Sing along**, or tap **Practice once more**. **Skip to record** is always there, and **Choose another part** if this one isn\'t right.',
                        ['tip' => 'On your turn, **Again** repeats the phrase. To hear your guide on your turn, turn it on in **Settings**, under **What you hear**.'],
                    ]],
                    ['The whole song', [
                        'Sing your part straight through, live, with the others. Choose how you hear your part: **Listen**, **Sing along** (your guide sings with you) or **On your own** (your guide goes quiet while the others keep going).',
                        'On a bigger screen, the song\'s lines run along the bottom, each filling as it\'s sung: tap one to go there.',
                        'A bar before you come in after a rest, a card says **Get ready** and counts the beats.',
                    ]],
                    ['What you hear', [
                        '**Settings** opens on **What you hear**: every part, yours first as your guide, each on or off. The melody\'s row has a small **Melody** tag: on a harmony part, it plays softly under your guide while you listen.',
                        'Your guide has a level for Sing along: **Soft**, **Medium** or **Loud**. While you record, your guide is off unless you turn it on, even mid-take.',
                        'What you choose is kept for this song on this device, and your guide\'s level for every song. **Settings** shows a dot while something is off, and **Reset** puts it all back.',
                        'Sing plays what you choose here, whatever the studio\'s mute and solo say. Without headphones, the others play softer while you record, so less of them reaches your mic.',
                    ]],
                    ['Words, Notes or Staff', [
                        'Choose **Words**, **Notes** or **Staff** in **Settings**, under **Display**, then **Show**.',
                        '**Words** shows the line being sung, big, with the syllable now in your part\'s color and the next line under it.',
                        '**Notes** shows your notes as bars moving toward a line, each with its word and its name, and the other parts faint above and below.',
                        '**Staff** shows the music on a staff. A part with no words, like a bass on "oo", always shows it.',
                        ['shot' => 'learn-a-part--notes', 'alt' => 'Notes on a bigger screen: Your turn at the top, the note to sing now with In tune beside it, the Alto\'s notes with their words moving toward the now line, your voice as a red line on them, and Loop line and Record.'],
                    ]],
                    ['Your notes light up', [
                        'On your turn and while you record, we hear you as you sing. In Notes, your voice is a dot in your part\'s color that grows as you sing louder, with a trail that fades behind it, and each note lights up as you hit it.',
                        'In Words, the syllable glows when you hit it, and the line under the words says **On the note.**, **A little higher** or **A little lower**.',
                        'A missed note just dims and slides past. Nothing turns red.',
                        ['shot' => 'learn-a-part--stage', 'alt' => 'Words on your turn: the line huge with the syllable lit in the Alto\'s color, On the note. under it, and Your turn at the top.'],
                    ]],
                    ['Loop, slow down and your first note', [
                        '**Loop line** (on a phone, **Loop**) plays the line you\'re in over and over. Tap it again to stop.',
                        'To slow down, open **Settings**, then **Speed**: 100%, 85% or 70%. In the whole song on a bigger screen, the minus and plus beside **Tempo** do the same. Recording is always at full speed, so your take fits with the others.',
                        'In the whole song, before you start, a line says the word and note you come in on, with **Hear note**. Just before you come in, **Play my first note** does the same.',
                        '**Settings** also has **Note names** (D4, do re mi, 1 2 3, or Off), **Keyboard down the side** and **Other parts on the lane** for Notes, and **Chords underneath** on songs with chords: a soft backing to tune to, never recorded.',
                        'On a computer, **Keyboard shortcuts** are on: R to record, L to loop, N for the next phrase, M to turn your guide off or on, and Space to play.',
                    ]],
                    ['Record your part', [
                        'In Part by part, tap **Record the Alto** (your part\'s name) at the **Record** step. In the whole song, tap **Record**.',
                        'Put your headphones on when we ask, choose **Wired** or **Bluetooth** and tap **Start recording**, and run the timing check the first time you record with a mic.',
                        'A bar of clicks counts you in, then everything else steps aside: the red **Recording** label with your part and the take (**Take 1**), your notes big, and the words, the syllable you\'re on in your part\'s color. **Settings** is there too, with just **What you hear**.',
                        'Sing along with the others. At the bottom are the time, how much has been on pitch so far, and **Start over**, which begins the take again.',
                        'The take stops by itself half a second after the song ends, and your review opens. To stop sooner, tap the big red **Stop and keep** button.',
                        ['shot' => 'learn-a-part--recording', 'alt' => 'Recording the Alto: the red Recording label and Take 1, the Alto\'s notes, the words with the syllable sung now highlighted, and how much is on pitch so far with Start over and the stop button at the bottom.'],
                        ['tip' => 'Slowed down? We offer **Back to full speed** first.'],
                    ], 'steps' => true],
                    ['After a take', [
                        'After a take, your part\'s review opens. **Hear it with the others** plays your take with the other parts you hear (**What you hear**, in **Settings**, chooses them).',
                        '**One thing to try** names the phrase and the words that missed, and how to fix them. Under it, each phrase shows how much was on pitch and how many notes were off.',
                        'Tap a phrase to see its pitch line, with a key: **Target**, **You** and **Needs another go**. Play the phrase to hear it, or re-sing just that line.',
                        '**Nudge timing** moves the take if it sounds early or late, and **Trim the ends** cuts the first breath or the reach for Stop. When it\'s right, tap **Record the Soprano next** (the next part\'s name), or **Sing again** to sing it over.',
                        'The review\'s heading says how it went, like **Close: 77% on pitch**: **Excellent** from 90%, **Close** from 70%, then **Getting there** or **A tricky one**. Signed in, a take that beats your best on the part offers **Add it to the leaderboard**, and says who will see your score. Nothing is sent until you tap it, and **Take it off** removes it.',
                        'If we could hear the other parts through your mic, we say so, and that take doesn\'t count against you. Headphones give you an accurate result.',
                        ['shot' => 'learn-a-part--report', 'alt' => 'The review after an Alto take: one thing to try, the two phrases with how much was on pitch, and phrase 1\'s pitch line with Play phrase 1 and Re-sing phrase 1.'],
                    ]],
                ],
            ],
            'studio' => [
                'title' => 'Recording in the studio',
                'summary' => 'Record parts, keep your best take, fix a phrase or the ends, set the timing, mix the parts, sing with friends and export.',
                'sections' => [
                    ['The studio', [
                        'The studio is where a song\'s parts are recorded and mixed. Open one from **Your songs** on the home, or tap **Open in the studio** in Sing.',
                        'Each part has a row: a circle to pick it for recording, its color and name, a tag (**Guide**, **Your take**, or a friend\'s name), **Solo** and **Mute** (**S** and **M** where the row is narrow), and its waveform across the song. Above them, a line says how many parts are recorded by you.',
                        'Tap a part\'s name to open its row: **Level** and **Pan**, each with its value, the **Timing** of your take, then **Retake**, **Trim**, **Rename** and **Voice**, **Learn it in Sing** for a song\'s part, and its **Takes**. **Voice** has the rest.',
                        'The part picked to record says **Next to record**, and a recorded part says when, for example **Recorded 1 hour ago**. Under the ruler, **Words** shows the song\'s lines: the one you\'re on is filled, and a tap goes there.',
                        'On the home, **New song**, then **Just record**, opens an empty studio on **Record your first part**: every part you add stacks on top, and you hear the others while you record.',
                        ['shot' => 'studio--overview', 'alt' => 'The studio for Amazing Grace: the words as lines under the ruler, the Soprano and Alto tagged Your take and recorded an hour ago, the Tenor and Bass as guides, the Tenor picked and Next to record, and the red Record Tenor button with Headphones, Count-in, Click and Polished beside it.'],
                    ]],
                    ['Record a part', [
                        'Put your headphones on.',
                        'Tap the circle next to the part you\'ll sing. It starts on the next part without your take, in the order the song suggests. Tap it again to unpick it: the red button then says **Pick a track to record**.',
                        'Tap the red button. It names the part, for example **Record Tenor**, or **Retake Tenor** once it has your take, and recording always starts from the beginning of the song. When every part has your take, it says **Record new part**. In a song of your own, it names the track, for example **Record Track 1**, then the next one: the next track waits at the bottom, **Armed for recording**, and **Add track** adds another. Two parts are free on each song of your own; a third takes Plus, which shows when you tap it. Library songs and lessons are never limited.',
                        'The first time with a mic, we run the timing check. It takes about 10 seconds.',
                        'A bar of clicks counts you in, with big numbers on screen. Every part that isn\'t muted plays while you sing, the one you\'re recording too (its guide, or your earlier take), softer without headphones.',
                        'Tap **Stop recording** when you\'re done.',
                        ['shot' => 'studio--recording', 'alt' => 'Recording the Tenor on a phone: the line being sung at the top, the Tenor\'s row outlined in red with its waveform growing, then the time and Stop recording at the bottom.'],
                        ['tip' => 'Keep your phone unlocked while you record. If a call or a locked screen stops a take, we keep it up to that moment.'],
                    ], 'steps' => true],
                    ['Headphones, count-in and click', [
                        'On a bigger screen, three switches beside the red button say what recording will do: **Headphones** (so we don\'t ask before each take), **Count-in** (a bar of clicks, then sing) and **Click** (a steady beat while you sing).',
                        'On a phone, they\'re on the card for the first voice in an empty song of your own: **Headphones**, **Count-in** and **Click**.',
                        '**Song settings** has the **Key**, with minus and plus and **Find my key with a range check**, the **Parts** for 2, 3 or 4 singers, and **Count me in** and **Metronome** as switches. A song of your own has its **Tempo (BPM)** and **Time signature** too. **Save** keeps what you changed. It\'s the sliders button at the top on a bigger screen, or in the More menu on a phone.',
                    ]],
                    ['Takes and your best one', [
                        'Each part keeps every take. To sing it again, pick it and tap the red button (**Retake Tenor**, for example), or open its row and tap **Retake**: the new take is used, and the earlier ones are listed under **Takes**, each with a play button, **Use this take** and a bin to delete it.',
                        'Straight after, **Undo: use the previous take** on the notice above the transport puts the earlier take back.',
                        'Signed in, a take you delete from **Takes** waits in **Recently deleted** for 30 days: Settings, then **See what\'s using space** under Storage, then **Restore take**. A take only on this device can\'t come back.',
                        'For a song\'s part, **Voice**, then **Delete take**, goes back to the guide.',
                        'If a take comes out silent, we say so. Pick another mic, then record again.',
                    ]],
                    ['Fix one phrase', [
                        'After a take in Sing, tap **Re-sing a phrase**.',
                        'Pick the phrase to sing again. The rest of your take stays as it is.',
                        'Tap **Sing it**. You hear the others and a count-in, then sing just that phrase. It stops by itself.',
                        'Tap **Hear it in place**, then **Keep it**, **Try again**, or **Keep the old one**.',
                        ['tip' => 'If the join sounds a little different from the rest, we say so, and offer **Record the whole part again**.'],
                    ], 'steps' => true],
                    ['Trim the ends', [
                        'Trim cuts a breath, a cough or the reach for Stop. In the studio, tap the part\'s name and then **Trim**. In Sing, after a take, tap **Trim the ends**.',
                        'Drag either end of the take by its grip, or use the minus and plus under **Starts at** and **Ends at**. Each card zooms in on its end, with **Hear start** or **Hear ending**.',
                        'Where there\'s a breath at the start or the click from Stop at the end, a suggestion offers to cut it, with the time to cut at. **Snap to beat** keeps the ends on a beat, and moves them a beat at a time.',
                        '**Play trimmed part** plays what you keep, and **Reset** puts it back. Nothing is deleted: you can widen it again any time.',
                        'In the studio, with two or more takes, **Line up every part** trims them all to start together (**Same start**) or end together (**Same end**). Undo puts them all back.',
                        ['shot' => 'studio--trim', 'alt' => 'Trim Alto: the take with its cut ends hatched and a grip at each, Keeping and the length, then Starts at and Ends at, each zoomed in with its time, minus, plus and Hear start or Hear ending.'],
                    ]],
                    ['The timing', [
                        'Open **Microphone and timing**: in the More menu on a phone, or the mic at the top on a bigger screen, with its name and whether it\'s listening. It shows your mic, its level and your timing, with **Check timing** or **Check again**.',
                        'If you switch headphones or mics, we ask **New headphones or mic?**. Tap **Check the mic and timing**.',
                        'To nudge one of your takes, tap its name and use the minus and plus beside **Timing**, 10 ms at a time. **As recorded** puts it back.',
                        'Parts out of time has the whole check, step by step.',
                    ]],
                    ['The mixer', [
                        '**Solo** (**S** on a narrow row) plays only the soloed parts. **Mute** (**M**) leaves a part out. A muted part\'s **Mute** is lit and its name says **Muted**; while another part is soloed, the others\' **Mute** is softly lit. Every part you can\'t hear is grayed.',
                        'Tap a part\'s name for its **Level**, with its value (100 is as recorded), and its **Pan**, from **L** to **R** with **C** in the middle, on any screen.',
                        '**Voice** has **Practice this part**, the part\'s **Name**, and under **Mix** its **Volume**, **Pan** and **Timing**, on any screen. Where a real singer sang the part, **Guide voice** chooses them (**Recommended**) or the **Practice voice**. Under **Your take**: **Delete take**, **Trim** and **Re-record**.',
                        'Mute, solo and level are for the studio and its export. Sing plays the parts you choose in its **What you hear**.',
                        ['shot' => 'studio--mixer', 'alt' => 'The parts on a bigger screen: each with Solo and Mute, the Tenor soloed and the other parts grayed, their Mute lit.'],
                    ]],
                    ['Sing together', [
                        'Friends you invite record their own parts and hear everyone else\'s. You stay in charge of the key, tempo and title.',
                        'In the studio, tap **Invite singers** at the top (on a phone, **Sing together** in the More menu). You need to be signed in.',
                        'A song that isn\'t in your account yet asks you to save it first: tap **Save and invite**, and your takes and settings come with it. **Not now** goes back.',
                        'Under **Invite a friend**, choose **Any part** or **For a part**, then **Make a link**. Send it to one friend yourself: it works once, until the date it shows, and we don\'t send it for you.',
                        '**Who\'s singing** lists everyone, with a link not used yet that you can **Take it back**. **Remove** takes a singer out, with their parts or keeping them.',
                        'A friend\'s part shows their name, and only they change it. Up to 20 friends can sing on a song.',
                        'Singing in someone else\'s song, you add and change your own parts and hear everyone\'s. **Leave the song** asks whether your parts stay for the others.',
                    ]],
                    ['Hear it polished, and export', [
                        'Once something\'s recorded, turn on **Polished** beside the red button (on a phone, **Hear it polished** is in the More menu too). It levels the parts, smooths loud and quiet moments, and adds a room. Your recordings stay as they are.',
                        '**Export**, at the top (in the More menu on a phone), makes a file. Under **What to export**, choose the **Mix**, a **Learning track** (one part louder, left out, in one ear or on its own, for learning it), **Learning tracks for every part** (each part louder and without it, in one ZIP) or **Each part on its own**, a ZIP of WAVs.',
                        'Under **Sound**, **Polished** balances the parts and sets the loudness, with a **Room**: **Dry**, **Small room**, **Hall** or **Chapel**. **Piano chords underneath** adds soft backing that follows the harmony.',
                        'Under **File**, name it and choose WAV (full quality) or MP3 (smaller, for sending), then tap **Export WAV** or **Export MP3** at the bottom, beside how big the file will be. Your first 3 songs\' mixes are free, either way; after that, the mix and **Each part on its own** come with Plus.',
                        'A part muted in the studio is left out, and we say so: **Include it** puts it back in the file.',
                        ['shot' => 'studio--export', 'alt' => 'Export Amazing Grace on a bigger screen: Mix chosen, Polished on with a room, the file name with WAV, and the size and length at the bottom.'],
                        'Sharing your harmony has the rest: links, videos and files.',
                    ]],
                ],
            ],
            'settings' => [
                'title' => 'Settings and your account',
                'summary' => 'Your profile, ways to sign in, how it looks, reminders, the mic, your plan and storage, your data and getting in touch.',
                'sections' => [
                    ['Open Settings', [
                        'Signed in, tap your name or picture at the top of the home.',
                        'Settings is in five groups: **Learning** (stars and badges, your range, how you sing and reminders), **Choir groups**, **AI voices** (where AI is offered), **Sound and voice care**, and **Account and device** (your profile, sign-in, plan and storage, your data and this device). On a bigger screen they\'re listed down the side: tap one to jump to it.',
                        'Not signed in? Settings says what\'s kept on this device, and offers to make an account. **Learning**, **Sound and voice care** and **This device** are still there.',
                        ['shot' => 'settings--page', 'alt' => 'Settings on a bigger screen: its groups down the side, and their settings beside them.'],
                    ]],
                    ['Your profile', [
                        'The profile card has your photo (**Choose a photo**: a JPEG, PNG or WebP, up to 2 MB), **Your name**, your **Handle**, **About you**, and your Bluesky and X handles. Tap **Save**. **Hide profile** shows your songs and scores as Anonymous to others, and saves at once.',
                        'Your name is how you appear in Stackapella, and the name learners see on the guides you sang. A handle is letters, numbers and underscores, 3 to 30 of them. Everything but your name is optional, and all of it shows on your public profile.',
                    ]],
                    ['Email, password and ways to sign in', [
                        'Making an account asks **When were you born?**: the month and year only, so Stackapella suits your age. It\'s never shown to anyone.',
                        'Under **Account and sign-in**, tap **Change** beside your email. Type the new one under **New email** and tap **Change my email**. It changes once you open the link we send there.',
                        'Tap **Change** beside your password, then **Change my password**: it signs you out everywhere else. Signed up with Google or Apple? **Add a password** lets you sign in with your email too.',
                        '**Ways to sign in** lists **Google**, **Apple** and **Email and password**, with a green dot for each you use, and **Remove** or **Add**. Your only way to sign in stays: add another first.',
                        'For your safety, some changes ask you to sign in again first.',
                    ]],
                    ['How it looks', [
                        'Tap the theme button at the top of Settings, or of the home. On a bigger screen it says **Theme**.',
                        '**Mode**: **Light**, **Dark**, or **Auto**, which follows your device.',
                        '**Color**: four sets, each with a dark and a light look. Until you choose, dark uses Graphite and light uses Warm.',
                        '**Accent**: the color of links and what\'s chosen. Keep your theme\'s own, pick another, or choose your own color. We keep every choice readable in your theme. **Stars and badges**, the first row of **Learning**, is on until you turn it off. Off, you see only your results, with no stars, XP, badges, weeks in a row or leaderboards, and you keep what you\'ve earned.',
                        'Tap **Done**.',
                        ['shot' => 'settings--theme', 'alt' => 'Appearance on a phone: Mode with Light, Dark and Auto, the four themes with a light and a dark preview each, and the accents.'],
                    ]],
                    ['Reminders, choir groups and sounds', [
                        'Under **Learning**, tap **Practice reminders**, then turn on **Remind me to practice**. Pick your **Days** (or **Weekdays** or **Every day**) and a **Time**. Changes save as you make them, and the next reminder is written underneath.',
                        '**Send a test** shows one on this device straight away. At most one reminder a day, and never anything else. Reminders are set for each device, and the first time your browser asks if it may show notifications.',
                        'On an iPhone or iPad, reminders need Stackapella on your home screen.',
                        'Under **Choir groups**, **Choir groups** opens your groups, to join one or start your own. The page about choir groups has the rest.',
                        '**Sounds**, under **Sound and voice care**, plays a short sound when your stars land, your mic is heard, or something special happens. Turn it off for quiet. It\'s set for this device. **Voice-care notes**, beside it, says so quietly after 20 and 40 minutes of singing in a day.',
                        '**How you sing** says what happens when you open a song to sing: **Ask each time**, **Part by part** or **The whole song**. Ticking **Use this every time** in Sing sets it too.',
                        'If you chose not to be asked before discarding a draft, **Ask before discarding drafts** turns the question back on. Deleting a song always asks, and offers **Undo** for a few seconds after.',
                    ]],
                    // AI as a choice (docs/ai-optional-plan.md): the Settings switch, shown once the app has it.
                    ['AI features', [
                        'Under **AI voices**, **AI features** turns everything in Stackapella made with AI on or off: AI guide voices, Hear yourself as an AI choir and lending your voice.',
                        'A new account starts with it off, unless you came through Hear yourself as an AI choir. After you record a part, the app may ask you once whether you\'d like to try it. Change it here any time.',
                        'With it off, a part with no real singer yet plays our practice voice, nothing you hear is made with AI, and your voice isn\'t lent to anyone.',
                        'Turning it off deletes nothing: your AI choir songs are kept, and come back when you turn it on.',
                        'Under 18, on means AI guide voices only. Hear yourself as an AI choir and lending your voice are for 18 and over.',
                    ], 'flag' => 'ai_optional'],
                    ['The mic and timing', [
                        'The mic and the timing check are in the studio, where you record. Open a song, then **Microphone and timing**: in the More menu on a phone, or the mic at the top on a bigger screen.',
                        'Under **Record with**, pick the mic you sing into, and watch its level move. **Check timing** measures your delay. Run **Check again** after you change headphones.',
                        'The studio\'s **Headphones** switch stops the question before each take. In the question itself, **Don\'t ask again** does the same.',
                        'The pages about the mic and parts out of time have the details.',
                    ]],
                    ['Your plan and storage', [
                        '**Plan and storage** says whether you\'re on the **Free plan** or **Plus**. **See Plus** (or **Manage your plan**, on Plus) opens the plan page. Plus and billing covers paying, canceling and refunds.',
                        '**Storage** is a bar of the space your recordings use in your account, and how much you have. On the free plan, **More room with Plus** opens the plan page.',
                        '**See what\'s using space** opens **Storage**: **Space**, and **Your songs**, biggest first. Open a song to see its current takes and the older takes you didn\'t keep. **Clear older takes** frees their space. **Course voice takes**, the first takes kept on this device for Then and now, has its own **Delete**.',
                        '**Recently deleted** keeps deleted songs and replaced recordings for 30 days, each saying when it\'s gone for good. They don\'t use space or count toward your songs. **Restore** brings a song back, **Restore take** brings back a recording as an older take, and **Delete now** removes it for good.',
                        ['shot' => 'settings--storage', 'alt' => 'Storage on a phone: Space with each song\'s share, and Your songs, biggest first.'],
                    ]],
                    ['Your data, signing out and deleting', [
                        '**Download my data**: tap **Prepare my data**, and **Download** appears once it\'s ready. Your privacy has the details.',
                        '**Sign out** signs out this device. **Sign out everywhere** signs out every device. Your songs on this device stay here.',
                        '**Delete my account** deletes your account, your songs and your recordings for good. Your privacy says what\'s deleted and what stays. Under **This device**, signed in or not, **Delete everything here**, then **Delete everything**, clears the songs, takes, course progress, drafts and settings kept in this browser, and signs you out here. Songs backed up to your account come back when you sign in again.',
                    ]],
                    ['Contact us', [
                        // Where Contact us is follows feedback2, which moves it to the top of Settings (docs/feedback-plan.md).
                        ['text' => '**Contact us** is at the bottom of Settings. We read every message.', 'unless' => 'feedback2'],
                        ['text' => '**Contact us** is at the top of Settings: on Home, tap **Settings**. We read every message.', 'flag' => 'feedback2'],
                        'Choose what it\'s about (**Account or Plus** for anything about your account or paying), and say what happened: the box suggests what helps for that topic. For a recording problem, or something broken, **Include device details** is on; **See exactly what\'s sent** shows every detail, and never any audio. Tap **Send message**: We reply by email.',
                    ]],
                ],
            ],
            // Play along (docs/play-along-plan.md, item 8), behind play_along (HelpGuide::FLAGGED): listed and found only while it's on.
            'play-along' => [
                'title' => 'Play along on guitar or ukulele',
                'summary' => 'Chord shapes over the words as you sing, with a capo, a count-in and a pedal to turn the lines.',
                'sections' => [
                    ['Turn it on', [
                        'In Settings, under Learning, find **I play** and pick **Guitar**, **Ukulele** or **Baritone ukulele**. **Just singing** turns it off. With an instrument picked, **Left-handed** mirrors the chord diagrams.',
                        'Or open a song and, under More ways, tap **Play along**, then your instrument. The song opens in Sing, ready to play.',
                        'Signed in, your choice follows you to your other devices.',
                    ]],
                    ['The chords over the words', [
                        'In Sing\'s Words view, each chord sits over the syllable where it starts, and lights as the song reaches it.',
                        'The chord strip shows the chord you\'re on with its shape for your instrument, and the chord coming next, so you can get your fingers there early.',
                    ]],
                    ['Easy chords, or as written', [
                        'In Sing, open **Session settings**. Under **Playing along**, **Chords** is **Easy** or **As written**.',
                        'Easy keeps the chords on the strong beats and leaves out passing chords and extra notes, so you have time to change. As written is every chord in the arrangement.',
                        'A musician is playing through twelve songs\' Easy chords on guitar and ukulele, Amazing Grace and Silent Night among them. Every other song\'s Easy chords are made from its arrangement automatically.',
                    ]],
                    ['Capo and key', [
                        '**Capo** suggests the lowest fret where your shapes are open, or else the one with the fewest barres. Move it with minus and plus, and a button brings back the suggestion. On ukulele, none is suggested.',
                        'A capo keeps the song in its key, so the voice singing with you still fits.',
                        'When a song has one, the Easy key button moves it to a key with easier shapes. That changes the key you sing in too, so the practice voice sings.',
                    ]],
                    ['Hands free', [
                        '**Count me in**, under Playing along, plays a bar of clicks before the song starts, so your hands are ready.',
                        'While you play, **Speed** has a 55% stop, for time to change chords.',
                        'The right arrow or Page Down goes to the next line, and the left arrow or Page Up plays the line again. Page-turner pedals send these keys.',
                    ]],
                    ['Recording while you play', [
                        'When you record, we ask **Playing while you sing?** Tap **Yes, I\'m playing** or **Just singing**. **I play while I record**, under Playing along, changes it later.',
                        'A take you play on isn\'t scored and has no live pitch, since we can\'t tell your voice from your strings.',
                        'Use headphones so the guides stay out of your take, with one ear off to hear your instrument. Put the phone an arm\'s length away, level with where the neck meets the body.',
                        'Your instrument is in that take, so sing your other parts without it, or it\'s doubled.',
                        ['tip' => 'We never listen to your playing or score it. The chords come from the song\'s own arrangement.'],
                    ]],
                ],
            ],
            'your-part-and-key' => [
                'title' => 'Your part and key',
                'summary' => 'Find the part that suits your voice, change the key or speed, and choose who sings your guide.',
                'sections' => [
                    [
                        'Check your range',
                        [
                            'Tap "Check my range". "Find your range" asks for your lowest note first: sing your lowest comfortable note on "ah" and hold it until it says "Got it", then tap "Next". Do the same for your highest. "Try again" sings that note again.',
                            'We show your comfortable range, then each part: "Fits as written", "Fits in" a new key, or "A stretch for your voice". The best one is marked "Best for you".',
                            'Tap "Use this" on a part to sing it, in the key shown.',
                            'If we couldn\'t hear a steady note, sing a little louder and hold it for a couple of seconds.',
                            '"Check my range" is in Sing where you pick your part, and under Your part. On Your voice, "Measure again" checks your range on its own.',
                        ],
                    ],
                    [
                        'Choose your part',
                        [
                            'Once we know your range, a song opens on a part for you, and we say which: as a new singer, the melody, in your own octave; after that, the part that fits your range best. If we don\'t know your range yet, pick the part that sits best in your voice. Each one shows its lowest and highest notes.',
                            'To switch later, tap your part\'s name at the top of Sing (on a phone, it\'s the first row in Settings). Your part lists them all: tap another.',
                            'On a song\'s part page, sing along for about ten seconds and it says whether the part sits well in your voice, or which part may suit you better. Then **Learn this part in the app** opens on Record with the other parts playing, so you hear yourself in the harmony.',
                            'Your range is a starting point, not a label: sing any part you like.',
                        ],
                    ],
                    [
                        'Change the key',
                        [
                            '"Use this" after a range check moves the song into that key. Once we know your range, a song you learn starts in the key that fits it. In Part by part, while nothing in the song is recorded, "Not in your range?" moves it down or up a semitone with minus and plus.',
                            'Or open the song in the studio, then Song settings. Beside Key, tap minus or plus to move it down or up a semitone, up to 7 either way. "Find my key with a range check" is there too.',
                            'Parts you\'ve already recorded stay in the key you sang them in. Record them again to match the new key.',
                        ],
                    ],
                    [
                        'Slow it down',
                        [
                            'In Sing, open Settings, then Speed: 100%, 85% or 70%. In the whole song on a bigger screen, the minus and plus beside Tempo do the same.',
                            'Recording is always at full speed, so your take fits with the others. If you tap Record while it\'s slowed, we offer "Back to full speed".',
                        ],
                    ],
                    [
                        'How you hear your part',
                        [
                            'In Sing, choose Listen, Sing along (your guide sings with you), or On your own (your guide goes quiet while the others keep going).',
                        ],
                    ],
                    [
                        'Choose your guide voice',
                        [
                            'Many parts are sung by a real singer. Tap your part\'s name at the top of Sing, and under "Who sings the Alto for you" (your part\'s name there), pick a singer ("Sung by" and their name) or the "Practice voice".',
                            'The practice voice is steady and even. Some find its pitch easier to match.',
                            'A real singer recorded the part in the song\'s own key, at full speed. In another key, or slowed down, you hear the practice voice, which follows any key and speed. We tell you when that happens, with a way to sing in the real voice\'s key.',
                            'You can also reach the voices from Settings, then "Guide voices", or in the studio: tap a part\'s name, then "Voice".',
                        ],
                    ],
                ],
            ],
            'plus-and-billing' => [
                'title' => 'Plus and billing',
                'summary' => 'What\'s free, what Plus adds, getting it, canceling and refunds.',
                'sections' => [
                    [
                        'What\'s free',
                        [
                            'Free has no card and no time limit, and you can start without an account.',
                            'You get every course and every song in the library, unlimited workouts, your history, and the report on every take. Without an account you can sing lesson 1 of any course and seven songs; a free account opens the rest.',
                            'Record every part of a library song and two parts on each song of your own, polish the mix, download the mixes of your first 3 songs, and share links and videos. Up to 20 friends can sing on one of your songs, and choir groups are free.',
                            'Your account keeps 1 GB of recordings, and one private or unlisted arrangement of your own.',
                            'Recently deleted never counts toward your storage.',
                        ],
                    ],
                    [
                        'What Plus adds',
                        [
                            'Plus is for working with what you make. Learning stays free.',
                            '50 GB for recordings.',
                            'Every song\'s mix to download, as MP3 or WAV, and each part on its own (stems).',
                            'Unlimited private or unlisted arrangements.',
                            'Invite friends to sing on your songs, and start choir groups.',
                            // After the lines tracks.php, teams.php and seats.php replace by place (0 to 4): kept fifth.
                            'Unlimited parts on your own songs.',
                            'A small Plus badge by your name on the page of each song you share, while you have Plus. Turn it off with **Show my Plus badge**, in Settings under Profile or when you share. It never shows for anyone under 18.',
                            'Plus is :price_month a month, or :price_year a year.',
                        ],
                    ],
                    [
                        'Getting Plus',
                        [
                            'Sign in and confirm your email. Then open Settings (tap your name or picture at the top of the home page), and "See Plus" under Plan and storage.',
                            'Choose Yearly or Monthly and the currency to pay in, then "Get Plus yearly" or "Get Plus monthly" with the price. Checkout shows the price with tax before you pay anything.',
                        ],
                    ],
                    [
                        'Canceling',
                        [
                            'Cancel online, any time: Settings, then "Manage your plan" under Plan and storage, then "Manage your plan" again under Your plan to open the billing page, and cancel there.',
                            'Plus stays on until the end of the period you\'ve paid for, and nothing more is charged. Your plan says "Plus is canceled and stays on until" that date.',
                            'If your Plus is paid by invoice, write to us to change it.',
                        ],
                    ],
                    [
                        'When Plus ends',
                        [
                            'Nothing is deleted, and you can play and export everything.',
                            'If your recordings are over the free plan\'s 1 GB, new ones stay on your device until there\'s room.',
                        ],
                    ],
                    [
                        'Refunds',
                        [
                            'Ask us with Contact us in the app (choose "Account or Plus"), or write to :email from your account\'s address. We answer payment questions within 1 working day.',
                            'A refund goes back to the card you paid with, and usually reaches it in 5 to 10 days, depending on your bank.',
                            'In the European Union and the United Kingdom, you can withdraw within 14 days of buying, without giving a reason.',
                            'The refund policy has the full details.',
                        ],
                    ],
                ],
            ],
            'privacy' => [
                'title' => 'Your privacy',
                'summary' => 'What stays on your device, what we keep, and who can hear it.',
                'sections' => [
                    [
                        'On your device',
                        [
                            'Your singing stays on your device until you save it to your account or share it. Without an account, everything stays on your device.',
                            'The pitch feedback (your notes lighting up, and the report on your take) is worked out on your device.',
                            // The first week's day one beside today (docs/first-week-plan.md, change 4): ships with it.
                            'In your first week, 2 seconds of the note you hold in lesson 1 are kept on your device, so on day 7 you can hear it beside that day\'s. They\'re never sent to us, and they\'re deleted on day 14, or sooner when you tap **Got it** on **Your first week**, or **Delete everything here** in Settings.',
                            'No third-party analytics, no advertising, no tracking.',
                            ['text' => '**AI features**, under **AI voices** in Settings, is your choice. With them off, nothing you hear is made with AI, and your voice isn\'t lent to anyone.', 'flag' => 'ai_optional'],
                        ],
                    ],
                    [
                        'What goes to us, and when',
                        [
                            'When you\'re signed in, your songs and takes are saved to your account, so they\'re kept safe and open on your other devices. Your recordings go up once you\'ve confirmed your email.',
                            'When you share a harmony, its mix comes to us to make the link, and the video if you make one.',
                            'When you send a take to a coach or teacher, they get the take and its scores. A take you record for Stackapella comes to us to review.',
                            ['text' => 'When you write to us with **Contact us**, we get your message and only what **Sent with it** lists (you can change it before you send), never any audio. Signed in, it carries your account. Without an account, your email is optional: leave it only if you\'d like a reply.', 'flag' => 'feedback2'],
                        ],
                    ],
                    [
                        'Private by default',
                        [
                            'Your songs are private. Friends you invite to sing on one hear its parts.',
                            'A shared harmony can be heard only by people with its link. It isn\'t listed anywhere, and it isn\'t offered to search engines.',
                            'A choir group\'s director sees your name and whether each part you\'re given is not started, started or recorded. Never your recordings.',
                        ],
                    ],
                    [
                        'Your voice as a guide',
                        [
                            'If you let us feature a harmony you shared (the box "Stackapella may feature it on our X and Bluesky"), its parts may become guide voices that other singers learn from, credited to you.',
                            'Everyone who sang on it agrees first, and only people 18 and over can say yes.',
                            'To stop it, untick the box right after you share, or later open Share, tap "Use that link", and untick it or tap "Stop sharing". Its parts stop being guides. Deleting your account does the same.',
                            'A harmony you share by link without ticking the box is never used.',
                        ],
                    ],
                    [
                        'Download your data',
                        [
                            'Settings, then "Prepare my data" under Download my data. We email you when it\'s ready: everything you keep with us, with links to every take, in one file.',
                            'The download is there for 7 days.',
                        ],
                    ],
                    [
                        'Delete your account',
                        [
                            'Settings, then "Delete my account". Type delete to confirm. This can\'t be undone.',
                            'Your account and the recordings kept with it are deleted, your shared harmonies are taken down, and Plus is canceled.',
                            'Songs on this device stay here. To clear them too, Settings, then "Delete everything here" under This device.',
                            'For your safety, we may ask you to sign in again first.',
                        ],
                    ],
                ],
            ],
            'groups' => [
                'title' => 'Choir groups',
                'summary' => 'Share songs with your choir, give out parts, and see who has started and recorded theirs.',
                'sections' => [
                    [
                        'What a group is',
                        [
                            'A choir director starts a choir group, sends the singers its link, shares songs, and says who sings which part. Choir groups are free.',
                            'Singers join free, and learn every song shared with the group.',
                            'Choir groups are for singers 18 and over for now. We ask once.',
                            'A group holds up to 60 singers, and one director can run up to 5 groups.',
                            'Directing a choir? [Learning tracks for your singers](/for/choir-directors?ref=for-choirs-help), and everything else for directors.',
                        ],
                    ],
                    [
                        'Start a choir group',
                        [
                            'Sign in, open Settings, then tap "Choir groups". Tap "Start a choir group".',
                            'Give it a name, tick "I\'m 18 or over", then tap "Start the group".',
                        ],
                    ],
                    [
                        'Invite your singers',
                        [
                            'In the group, tap **Invite singers**: the group\'s link shows, with **Copy link**. Send it to your singers yourself: we don\'t send it for you.',
                            'Anyone with the link can join until you reset it. **Reset link** makes a new one and the old one stops working; singers already in the group stay.',
                        ],
                    ],
                    [
                        'Share songs and give out parts',
                        [
                            'Tap "Share a song", choose one from the library or from your own arrangements, then "Share it".',
                            'Beside the song, tap "Assign parts" and pick a part for each singer. Tap "Done" when you\'re finished.',
                        ],
                    ],
                    [
                        'What the director sees',
                        [
                            'For each singer and song: their part, and whether it\'s "Not started", "Learning" or "Recorded".',
                            '"Learning" means they\'ve started the song. "Recorded" means they\'ve recorded their part and it\'s saved to their account.',
                            'Never their recordings, and never their contact details.',
                            'The director can also rename the group, remove a singer, or end the group. What singers record always stays theirs.',
                        ],
                    ],
                    [
                        'For singers',
                        [
                            'Open the link your director sent. It says who invited you and shows the parts. Signed in, tap **Join the group**; new to Stackapella, type your email and tap **Accept invite**, or use Apple or Google. You\'ll learn the songs your director shares, with your part picked for you.',
                            'Tap "Open" on a song to start it. It joins your songs.',
                            'Your groups show on the home page too, under "Your choir groups".',
                            'To leave, tap "Leave the group". Your songs stay yours.',
                        ],
                    ],
                ],
            ],
            // Hear yourself as a choir (the coordinator, 2026-11-23): the whole page while own_choir is on
            // (HelpGuide::FLAGGED); every number from config (InfoPagesController::numbers).
            'your-choir' => [
                'title' => 'Hear yourself as an AI choir',
                'summary' => 'Sing about 30 seconds and hear a whole choir in a voice like yours: how it works, what\'s free, your voice, and deleting.',
                'sections' => [
                    ['How it works', [
                        'Open **Hear yourself as an AI choir** from Home, or from a song\'s page.',
                        'Choose what to sing for your voice: Happy Birthday twice through, about 30 seconds of Silent Night, Amazing Grace or Joy to the World, or **Hold the notes**: it finds your range, then you hold six notes from it, on "ah" then "oo". Any octave is fine, and it needn\'t be good singing.',
                        'With headphones, you hear the tune as you sing. Without, nothing plays: follow the words as they light up.',
                        'Every part of the song is then made in a voice like yours, using AI, usually within a few minutes. You can leave the app while it\'s made: if you\'re away when it\'s ready, we email you.',
                        'When it\'s ready, listen to your own recording, you with the choir, or the full choir, and share it.',
                        'In **The mix**, turn each part up or down, your own recording too, and choose the room it\'s sung in. It starts in a small room, and the room you pick stays for your next choirs. Changes are instant and use no minutes.',
                    ], 'steps' => true],
                    ['What\'s free, and what Plus adds', [
                        'Your first choir is free, once per email address: the song you sing for your voice.',
                        'Plus (:price_month a month or :price_year a year) includes :plus_minutes minutes of AI singing in each month of your subscription, about :plus_songs songs, counted from your renewal day. Every part counts: four one-minute parts are four minutes. Unused minutes don\'t carry over.',
                        'Plus given to you free, through a school, a partner or a coach, includes :comped_songs songs in any :window_days days.',
                        'Listening to a choir and sharing it are always free. Downloading it needs Plus.',
                        'Everyone can make up to :daily songs a day.',
                    ]],
                    ['Which songs, and which languages', [
                        'Most songs in the library: a song\'s page shows **Hear yourself as an AI choir** where it can be made.',
                        'The AI sings English words. A song in another language is sung on "oo" for now, apart from the Jewish songs, which sing their own words.',
                    ]],
                    ['Your voice', [
                        'We keep your recording, and a short reference of your voice made from it, privately in your account: your next songs need no new recording, and you can compare your own singing with the choir.',
                        'If you sing again and the new recording makes a less clear voice, or can\'t be used, your song is made from your earlier voice. **Use the new one for my next songs** switches to the new one.',
                        'Only you can use them, and only for your own choirs. They\'re never used to train an AI model, or to make a voice for anyone else.',
                        'Unused for :voice_months months, they\'re deleted by themselves.',
                        'Songs are made on our GPU provider\'s servers, which keep your recording, the voice made from it and the parts made in it encrypted for up to 7 days, then delete them.',
                    ]],
                    ['Deleting', [
                        '**Delete this choir** removes one song. It still counts toward your songs, and it can\'t be undone.',
                        '**Delete my voice**, under **Your voice**, deletes your saved voice and your recording. Songs already made stay; for your next song, you sing again.',
                        '**Stop making songs from my singing** deletes your saved voice and every song made from your singing. You can turn it on again any time.',
                        'Deleting your account deletes all of it. To keep the free choir to one per person, a one-way code made from your email address is kept: it can\'t be turned back into your address, and it\'s used for nothing else.',
                    ]],
                    ['Always labeled as AI', [
                        'Every part made this way is labeled as AI, in the app and on anything you share.',
                        'A file you download carries the AI marking inside it too.',
                        ['text' => 'It needs **AI features** on, under **AI voices** in Settings. With them off, a choir link offers **Turn on AI features**.', 'flag' => 'ai_optional'],
                    ]],
                    ['With friends', [
                        'Invite a friend whose voice sits higher or lower than yours. They sing for 30 seconds, and the parts that suit their voice are sung in a voice like theirs.',
                        'Your friend needs a free account and must be 18 or over. Joining costs them nothing: their parts use your minutes. Your free choir includes :free_friends friend; with Plus, up to :plus_friends.',
                        'A friend can leave any time: their parts are deleted from the song and from any page it\'s shared on, and yours play again.',
                    ], 'flag' => 'own_choir_together'],
                    ['If a song doesn\'t come out', [
                        'The app says what went wrong and how to fix it: too quiet, too loud, too much background noise, a tune it couldn\'t follow, or too little singing.',
                        'Sing again somewhere quiet, about a hand\'s width from the mic, at normal volume.',
                        'If your singing drifted off the key, sing along with the guide next time: it gives you the starting note.',
                        'A loud breath just before a line, or moving after the last note, can stop it too: breathe a moment earlier, turned a little away from the mic.',
                        'A failure on our side doesn\'t count toward your songs or your minutes. If your recording can\'t be used, it usually doesn\'t count either: the app tells you when it didn\'t.',
                        ['text' => 'Still stuck? Tap **Contact us** at the bottom of **Settings**.', 'unless' => 'feedback2'],
                        ['text' => 'Still stuck? Tap **Contact us** in **Settings**.', 'flag' => 'feedback2'],
                    ]],
                ],
            ],
            'create' => [
                'title' => 'Making your own song',
                'summary' => 'Sing a tune or write it, get suggested harmony, and share it by link.',
                'sections' => [
                    [
                        'Where to start',
                        [
                            // Hum a tune is named only once the your_tune switch shows its card in the app.
                            ['text' => 'On the home page, tap "New song", the first card in Your songs, then "Make a harmony". Choose "Sing it", "Start from chords", "Hum a tune", "Write it", or "Open a file" (a song exported from Stackapella).', 'flag' => 'your_tune'],
                            ['text' => 'On the home page, tap "New song", the first card in Your songs, then "Make a harmony". Choose "Sing it", "Start from chords", "Write it", or "Open a file" (a song exported from Stackapella).', 'unless' => 'your_tune'],
                            'Your draft saves as you go. Leave any time, and find it in Your songs, marked "Draft", with Resume and Discard.',
                            'To turn a song you\'ve recorded into an arrangement, open its **Song settings**, then **Save as arrangement**.',
                        ],
                    ],
                    [
                        'Sing it',
                        [
                            'Pick a tempo you can sing comfortably: tap the beat, or choose Slow, Medium or Fast. Wear headphones, so the click stays out of your singing.',
                            'Paste the words, one line for each phrase, and fix any syllables that split wrongly. No words? Sing each phrase on "oo".',
                            'Sing the tune line by line, with **Play the key note** to hear the key\'s home note first. A bar of clicks counts you in; stop when you\'re done, or just go quiet. If you have a lower voice, say so, and we write the tune where it belongs.',
                            'Check the notes we found: tap any note to hear it, then move it higher or lower, split it, or join it with the next. Where a note looks like a slip (an octave away from its neighbors, or outside the key), we say why and offer **Fix it**, or **Fix the 3 we can** for all of them at once, and **Undo** puts them back.',
                        ],
                    ],
                    [
                        'Hum a tune',
                        [
                            'Choose **Hum a tune**, then **Start humming**. Hum or sing your tune in your own time, up to 60 seconds, with no words needed, and tap **Done** when you\'ve finished. Breathe between lines: that\'s how we find them.',
                            'Rather hum to a steady beat? Before you start, turn on **Use a click** and set its **Beats a minute** with Slower and Faster. Off, you hum in your own time.',
                            'We write down what you hummed, with its tempo, time and key. **Play it** to hear it back. If one line went wrong, tap that line, like **Line 2 again**, and hum just that line: the rest stays as it was. **Hum it again** starts over.',
                            'Rhythm not quite right? Tap **Tap along**, then tap **Tap on each beat** (or press Space) on every beat while your hum plays back, and we line the bars up. When we\'re not sure of the beat, we ask you to tap along.',
                            ['shot' => 'create--hum', 'alt' => 'Hum your tune, after humming two lines of Amazing Grace: 16 notes at 80 BPM in 3/4, key of G, drawn on the lane, and Next: Notes.'],
                            'Then, at **Notes**, fix any note in the note editor: drag it to move it, or drag an end to change its length. At **The other parts**, choose **Suggest them**, **Write them** or **Just the tune**. Then name it and save it, as below.',
                        ],
                        // Shown once the your_tune switch is on, like the app's Hum a tune card.
                        'flag' => 'your_tune',
                    ],
                    [
                        'Write it',
                        [
                            'Draw notes on the lane, drag to move them, and drag an end to change a length. Every note sounds as you go.',
                            'Writing a whole song is easier on a bigger screen. On a phone, tap a note to fix it.',
                        ],
                    ],
                    [
                        'Start from chords',
                        [
                            '**Pick the chords you\'ll sing over**: tap a card\'s play button to hear it, and tap the card to choose it. Name the chords in **Letters**, **Numbers** or **Numerals**.',
                            'At **Key and tempo**, pick your voice (or **Not sure? Check your range**): we suggest a key, with Lower and Higher, and you set the tempo, the feel and the backing sound.',
                            'Sing or hum over it: after a bar of clicks, the chords go round a few times, and we write down what you sing. The chords become the other parts.',
                        ],
                    ],
                    [
                        'Suggested harmonies',
                        [
                            'At "The other parts", choose "Suggest them" for an alto, tenor and bass made to fit your tune. Hear three styles (Simple, Warm and Bright) and pick one.',
                            'Not quite right somewhere? Tap "Try another chord" at that bar.',
                            'Or choose "Write them" to add the notes yourself, or "Just the tune" for one part.',
                        ],
                    ],
                    [
                        'Save it and try it',
                        [
                            'Give it a title, and say who wrote it: you, traditional (or in the public domain), or someone else. Songs by someone else stay private.',
                            'Choose who can open it, "Only me" or "Anyone with the link", then Save.',
                            'Saving opens your song\'s own page. Under **Pick your part**, choose 2, 3 or 4 **Singers**, then a part: each shows its range against **Your range**, the one that suits you is chosen first, and its play button plays it alone. **Hear all parts** plays them together.',
                            'Then tap **Learn the bass part** (or the part you chose) to learn and record it like any song.',
                            'The free plan keeps one of your songs in your account, and the others stay on this device. Plus keeps them all.',
                        ],
                    ],
                    [
                        'Share it by link',
                        [
                            'Sign in and open your song from the home page. Under **You made this**, a card says where it\'s kept: on your account, or only on this device and why. If details are missing, fill them in and tap **Back it up**.',
                            'Choose **Anyone with the link**, then **Copy link** or **Share**. Friends who open it can learn it, part by part. **Only me** keeps it to yourself.',
                            '**Edit**, **Make a copy** and **Export file** are under it. **Delete** asks first, and offers **Undo** for a few seconds after.',
                        ],
                    ],
                    [
                        'Coming next',
                        [
                            'Coming next: a chorus and a bridge suggested to fit your verse.',
                        ],
                    ],
                ],
            ],
            'sharing' => [
                'title' => 'Sharing your harmony',
                'summary' => 'Share links, videos with the words, exported files, and what others see.',
                'sections' => [
                    [
                        'Share a link',
                        [
                            'In the studio, tap Share (on a phone, it\'s in the More menu). Once you\'ve sung every part in Sing, Share is there too.',
                            'You need to be signed in, with your email confirmed.',
                            'Share shows a preview of what listeners will see: the song\'s name, which you can change right there, how many parts, how long, and whether it\'s polished.',
                            'Under "What to share", choose all the parts or "One part", and which. "Polished" balances the parts with a little room. Your takes aren\'t changed.',
                            'Anyone with the link can listen. It isn\'t listed or searchable, and you can stop sharing at any time. If you\'ve shared the song before, "Use that link" keeps the earlier one. For a new link, tap "Create link".',
                            ['shot' => 'studio--share', 'alt' => 'Share Amazing Grace on a bigger screen: the preview with the title, Four-part harmony, its length and polished, all 4 parts chosen, Polished on, and Create link.'],
                            'Tap "Copy link", or send it with "Message", "Email" or "More", or "Post to X" or "Post to Bluesky".',
                            '"Stop sharing" turns the link off at once, and its videos go too. It asks first. Your song stays as it is.',
                            'Sometimes your title shows as "Untitled song" until we\'ve had a quick look at it.',
                        ],
                    ],
                    [
                        'Share a video',
                        [
                            'After you share, "Share as a video" makes a vertical video of the best part, with the waveforms and the words, for TikTok, Reels and Shorts.',
                            'Choose "Waveforms", every part in one scrolling picture, or "Grid", a tile for each part with its waveform and its pitch line, lit while it sings. A small picture shows how it will look.',
                            'Choose Dark or Light, and whether to "Show the words", then tap "Make the video". It takes a minute or two.',
                            'A grid video shows your song\'s first 9 parts. Free, it\'s 720p and up to 30 seconds, with a small Stackapella mark in a corner. With Plus it can be HD (1080p) with no mark, up to a minute long, and you can turn off "End on our card". A part sung by an AI voice always says so.',
                            'Then tap "Share the video", or Download.',
                            'A video ends with a short link, so anyone who sees the video can find the harmony.',
                        ],
                    ],
                    [
                        'Export a file',
                        [
                            'In the studio, tap Export at the top (on a phone, it\'s in the More menu).',
                            'Choose what to export: the "Mix", a "Learning track", "Learning tracks for every part" (in one ZIP), or "Each part on its own" (one WAV a part, in a ZIP). WAV is the best quality; MP3 is smaller, for sending. Your first 3 songs\' mixes are free, either way; after that, the mix and "Each part on its own" are on Plus.',
                            'The mix is what you hear now, with each part\'s volume, pan, mute and solo. A muted part is left out unless you tap "Include it". Under Sound, "Polished" balances the parts and sets the loudness, with a room, and "Piano chords underneath" adds soft backing.',
                            'A "Learning track" is for one part: "Everything but this part" to sing over, "This part louder", "Split ears" (your part in one ear) or "This part alone", with a click and a bar of count-in if you like.',
                        ],
                    ],
                    [
                        'What people see on a shared link',
                        [
                            'The title, who sang it, a player for the harmony, the song and its credits, and the names of any guide voices.',
                            'Buttons to learn the harmony, or to make their own. They don\'t need an account to listen.',
                            'A shared link isn\'t listed anywhere, and it isn\'t offered to search engines.',
                        ],
                    ],
                    [
                        'Report',
                        [
                            'Anyone can report a shared harmony: tap Report at the bottom of its page, say what\'s wrong, add a note if you like, then "Send report". We take a look.',
                        ],
                    ],
                    [
                        'Make it private again',
                        [
                            'Open Share in the same song, tap "Use that link", then "Stop sharing". It asks first.',
                            'Its link stops working at once, and its videos go too. Your song stays as it is.',
                            'You can share it again any time, with a new link.',
                        ],
                    ],
                ],
            ],
        ],
    ],

    // The combined landing, candidate "grok" (/next-grok, docs/landing-next-grok-plan.md; noindex, unlinked): one stage,
    // nine scenes. It borrows the landing's words wherever they say the same thing; these are its own.
    'landing_next_grok' => [
        'title' => 'Harmony, made by you | Stackapella',
        'description' => 'Hear Amazing Grace in four parts, one part at a time, then make every part yours.',
        'lead' => 'Four voices, one song. Press play, tap a part to hear it alone, then make every part yours.',
        'play' => 'Play :song',
        'play_note' => 'Sound starts when you press',
        'alone' => 'Alone',
        'stage_label' => ':song, four parts',
        'parts_bar' => 'Hear one part',
        'scenes_label' => 'The page, scene by scene',
        'menu' => 'Menu',
        'scenes' => [
            'play' => 'Play',
            'listen' => 'Listen',
            'sing' => 'Sing along',
            'record' => 'Record',
            'share' => 'Share',
            'free' => 'Free',
            'choirs' => 'Choirs',
            'plans' => 'Plans',
            'start' => 'Start',
        ],
        'listen' => ['title' => 'Hear your part on its own.', 'body' => 'Tap a part and the others step back. Tap again and all four return, right where the song was.'],
        'sing' => ['title' => 'Sing along with a guide.', 'body' => 'A singer sings your part with you. Your pitch draws over the notes, and each one lights up as you hit it.'],
        'record' => ['title' => 'Record yours over the others, in time.'],
        'share' => ['body' => 'Every voice is yours. Send a link anyone can open, or a short video with the words. Nothing is public until you share it.'],
        'learn' => 'Learn the :part part',
        'free' => [
            'courses' => 'From your first note to barbershop. Short lessons with a guide voice.',
            'songs' => 'To learn part by part. Hear every one without an account.',
            'songs_go' => 'Pick a song',
            'tools' => 'Tuner, metronome, range test and more. No account.',
        ],
        'choirs_body' => 'Give out a part, and see who has started and who has recorded it. Every singer learns at home, so rehearsal is for singing together.',
        'voices_note' => 'Tenor and bass are the app\'s own practice voice.',
    ],
];
