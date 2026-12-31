// The song's own watercolor as Fly the Song opens (Hillel, 2026-12-24): on a torn sheet of paper over the whole screen, with the song's name on a slip of paper
// low down, for as long as the game takes to come. The start comes when it always did, onto the painting, and as the live picture is there the painting is
// washed away from the top down, and the land is what's under it. It's never waited for: its smallest file is sent for first (under 30 KB), on a line with room for it, a sharper one after the game's
// own files is laid over that, and with none here by the time the start is, the opening is js/fly-paper.js's alone, which lies under it either way.
// Loaded by js/fly-boot.js on the game's address, so it's written in old JavaScript. Everything moves by transform and opacity, which stay smooth while the page is busy.
// Its files are the site's (/song-media). `stackapellaPaper.paintingOf(id)` is every other place's way to a song's painting (components/flight-picker.js).
(function () {
    if (window.stackapellaPaper.paintingOf) return; // here already, sent for twice: the first stays
    var COMES = 260; // ms to be there
    var WASHES = 900; // ms to be washed away
    var STILL = 200; // ms to go, with reduced motion
    var AFTER = 480; // ms from the live picture's coming until it's all there under the painting (js/views/kite.js, washIn's plain fade)
    var SHARPENS = 500; // ms for the sharper file to be laid over the first
    var SLOW = 2500; // ms before the quiet line, as js/fly-paper.js
    var EDGE = 0.16; // how much of the height the wet edge wanders over
    // Each song's: the picture's number (or 'place', the country painted for the game where the song's page keeps a thing), its focus, the wide one's focus if it has one, its files' own mark, its name, and its credit where the license asks for one.
    // fly_song_paintings.py: begin
    var SONGS = {
        "abide-with-me": "4|35 52||2869cfc8|Abide with Me",
        "adir-hu": "5|40 45||eb3dc8b4|Adir Hu",
        "adon-olam": "6|45 50||a2907ebf|Adon Olam",
        "all-glory-laud-and-honour": "5|55 36||a5b36c84|All Glory, Laud and Honour",
        "all-through-the-night": "3|45 50||e71e51e3|All Through the Night",
        "all-we-like-sheep": "1|50 60||69c2c338|All We Like Sheep",
        "amazing-grace": "2|62 32|50 20|47e51cdd|Amazing Grace",
        "america-the-beautiful": "1|46 46||b67f0e80|America the Beautiful",
        "and-the-glory-of-the-lord": "2|60 38||32525db5|And the Glory of the Lord",
        "angels-from-the-realms-of-glory": "1|55 42||7d65a251|Angels from the Realms of Glory",
        "angels-we-have-heard-on-high": "4|42 55||a6562e47|Angels We Have Heard on High",
        "are-you-sleeping": "5|48 36||313f2688|Are You Sleeping (Frère Jacques)|Painted from a photo by AlSepPhoenix, CC BY 4.0",
        "arroz-con-leche": "1|60 50||77051ef6|Arroz con leche",
        "asleep-in-the-deep": "4|30 40||fc003b34|Asleep in the Deep",
        "auld-lang-syne": "1|45 44||9c07fb6e|Auld Lang Syne",
        "ave-maria-arcadelt": "1|42 50||4096bf07|Ave Maria (Arcadelt)",
        "ave-verum-corpus": "4|28 50||3207100c|Ave verum corpus",
        "away-in-a-manger": "5|45 50||e8e2c32f|Away in a Manger",
        "balm-in-gilead": "4|62 45||cf005e6f|There Is a Balm in Gilead",
        "battle-hymn-of-the-republic": "1|52 42||f8220c10|Battle Hymn of the Republic",
        "be-thou-my-vision": "4|30 35||f9390165|Be Thou My Vision",
        "befiehl-du-deine-wege": "4|70 50||23cdadd9|Befiehl du deine Wege",
        "behold-the-lamb-of-god": "1|60 60||95af1c40|Behold the Lamb of God",
        "blessed-assurance": "1|45 45||810b7b74|Blessed Assurance",
        "blow-boys-blow": "5|55 40||4b75a124|Blow, Boys, Blow",
        "blow-the-man-down": "3|48 45||13066e4d|Blow the Man Down",
        "brahms-lullaby": "5|50 50||3133602f|Brahms's Lullaby",
        "bully-in-the-alley": "5|40 55||3ee72bba|Bully in the Alley",
        "cantique-de-jean-racine": "1|40 40||68cc94ef|Cantique de Jean Racine",
        "cerca-de-ti-senor": "1|65 50||a55c08d1|Cerca de ti, Señor",
        "christ-the-lord-is-risen-today": "5|62 28||5ca2d69f|Christ the Lord Is Risen Today",
        "christians-awake": "2|50 35||0e5520ea|Christians, Awake!",
        "come-thou-fount": "5|45 45||ff7a0eba|Come, Thou Fount of Every Blessing|Painted from a photo by ECetc Church Photos, CC BY 4.0",
        "come-ye-thankful-people": "4|65 60||cc463ef8|Come, Ye Thankful People, Come",
        "comin-thro-the-rye": "5|55 50||5899aeaa|Comin' Thro' the Rye",
        "confutatis-mozart": "1|50 50||44dcfc9d|Confutatis (Mozart Requiem)",
        "coventry-carol": "4|44 45||79a13ecc|Coventry Carol",
        "crown-him-with-many-crowns": "1|72 42||b8781673|Crown Him with Many Crowns",
        "daisy-bell": "5|40 50||d7aa2107|Daisy Bell",
        "danny-boy": "4|45 50||104f18bd|Danny Boy",
        "deck-the-halls": "5|50 50||bffb964e|Deck the Halls",
        "deep-river": "4|55 50||cda59f07|Deep River",
        "der-mond-ist-aufgegangen": "1|60 50||2114eb8a|Der Mond ist aufgegangen",
        "didnt-my-lord-deliver-daniel": "2|40 42||9f51094a|Didn't My Lord Deliver Daniel",
        "die-gedanken-sind-frei": "1|45 50||a7f460c0|Die Gedanken sind frei",
        "dies-irae-mozart": "4|55 48||7a64feb2|Dies irae (Mozart Requiem)",
        "ding-dong-merrily-on-high": "2|65 42||93f0c343|Ding Dong Merrily on High",
        "down-by-the-old-mill-stream": "3|42 42||73923463|Down by the Old Mill Stream",
        "doxology": "1|50 62||ebb2af10|Doxology",
        "drunken-sailor": "1|52 45|70 50|8ceb15a0|Drunken Sailor",
        "echad-mi-yodea": "4|38 45||4a0d51a6|Echad Mi Yodea",
        "ein-keloheinu": "1|45 30||12ec4bd4|Ein Keloheinu",
        "el-cant-dels-ocells": "4|55 42||dde2e7b8|El cant dels ocells",
        "eliyahu-hanavi": "4|45 35||e71b5b8d|Eliyahu HaNavi",
        "every-time-i-feel-the-spirit": "1|76 38||8978ff5e|Every Time I Feel the Spirit",
        "ezekiel-saw-the-wheel": "3|46 40||a5babeeb|Ezekiel Saw the Wheel",
        "for-unto-us-a-child-is-born": "1|48 50||23ce26d9|For Unto Us a Child Is Born|Painted from an engraving by J. Henshall after Thomas Hosmer Shepherd, Wellcome Collection, CC BY 4.0",
        "go-down-moses": "3|60 42||0da10d33|Go Down, Moses",
        "god-rest-ye": "4|66 40||bac62743|God Rest Ye Merry, Gentlemen",
        "god-so-loved-the-world-stainer": "5|42 45||ad07a979|God So Loved the World",
        "good-christian-men-rejoice": "1|55 48||34786b9a|Good Christian Men, Rejoice",
        "good-king-wenceslas": "1|42 35||f41036ee|Good King Wenceslas",
        "greensleeves": "6|55 42||a03267e5|Greensleeves",
        "grosser-gott-wir-loben-dich": "1|45 55||9050090a|Großer Gott, wir loben dich",
        "guide-me-o-thou-great-redeemer": "1|42 66||fabfb23c|Guide Me, O Thou Great Redeemer",
        "hallelujah-chorus": "1|35 35||ab9668b9|Hallelujah Chorus",
        "happy-birthday": "4|50 50||17f40018|Happy Birthday",
        "hark-the-herald": "3|55 40||3b371ca9|Hark! The Herald Angels Sing",
        "haul-away-joe": "2|52 55||698e7111|Haul Away, Joe",
        "haul-on-the-bowline": "5|72 55||372012d9|Haul on the Bowline",
        "he-watching-over-israel": "1|62 35||267608b1|He, Watching over Israel",
        "heavenly-treasures": "4|50 50||2d0469c7|I Am Fill'd with Heavenly Treasures",
        "hey-ho-nobody-home": "5|55 40||6f567ce2|Hey, Ho, Nobody Home (round)",
        "holy-holy-holy": "4|35 42||379a977f|Holy, Holy, Holy",
        "home-on-the-range": "2|45 45||3a7a8931|Home on the Range",
        "how-lovely-are-the-messengers": "1|35 55||64ad65a2|How Lovely Are the Messengers",
        "i-saw-three-ships": "4|65 55||237d5899|I Saw Three Ships",
        "i-will-bow-and-be-simple": "1|58 45||86b49b63|I Will Bow and Be Simple",
        "in-dulci-jubilo": "1|44 42||80486523|In dulci jubilo",
        "in-the-bleak-midwinter": "1|62 50||8bfc2c23|In the Bleak Midwinter",
        "in-the-garden": "1|50 60||10b374b0|In the Garden",
        "it-came-upon-the-midnight-clear": "5|60 38||a2159689|It Came Upon the Midnight Clear",
        "it-is-well": "5|55 50||527fac4d|It Is Well with My Soul",
        "jerusalem": "5|45 42||bc123c26|Jerusalem",
        "jingle-bells": "5|45 45||8797e981|Jingle Bells",
        "joy-to-the-world": "4|62 50||62fd52ce|Joy to the World",
        "joyful-joyful-we-adore-thee": "1|45 62||2310fc86|Joyful, Joyful, We Adore Thee",
        "keep-on-the-sunny-side": "4|45 45||a6026d40|Keep on the Sunny Side",
        "ki-lo-naeh": "6|55 40||3c4f9075|Ki Lo Na'eh",
        "la-golondrina": "1|45 40||1f9c910a|La golondrina",
        "la-paloma": "1|45 55||a96f1ab7|La Paloma",
        "lacrimosa-mozart": "6|62 45||0d476aec|Lacrimosa (Mozart Requiem)",
        "las-mananitas": "5|48 42||e581eb6c|Las Mañanitas",
        "leaning-on-the-everlasting-arms": "1|45 50||0d66f7f7|Leaning on the Everlasting Arms",
        "leave-her-johnny": "1|50 52||9aa10852|Leave Her, Johnny",
        "lecha-dodi": "1|62 50||2fed7394|Lecha Dodi",
        "let-me-call-you-sweetheart": "5|40 50||47a35c53|Let Me Call You Sweetheart",
        "lift-every-voice": "5|45 55||962bf35c|Lift Every Voice and Sing",
        "loch-lomond": "4|72 30||e158ddf9|Loch Lomond",
        "locus-iste": "1|60 40||ba5d6bc0|Locus iste",
        "londons-burning": "5|40 50||eb2227bc|London's Burning (round)",
        "los-pollitos-dicen": "1|96 78||a1cafc87|Los pollitos dicen",
        "maoz-tzur": "place|50 35||1f22fde5|Maoz Tzur",
        "michael-row": "4|55 50||b3ba28b8|Michael, Row the Boat Ashore",
        "nearer-my-god": "5|55 45||86dd6c5a|Nearer, My God, to Thee",
        "noche-de-paz": "5|45 45||e4520581|Noche de paz",
        "now-is-the-month-of-maying": "6|55 35||328cdfca|Now Is the Month of Maying",
        "now-thank-we-all-our-god": "4|42 50||ee4759de|Now Thank We All Our God",
        "o-come-all-ye-faithful": "3|50 44||d07f9270|O Come, All Ye Faithful|Painted from a wood engraving, Wellcome Collection, CC BY 4.0",
        "o-come-o-come-emmanuel": "1|50 33||0053f087|O Come, O Come, Emmanuel",
        "o-for-a-thousand-tongues": "1|45 50||7a339ad9|O for a Thousand Tongues to Sing",
        "o-holy-night": "4|50 42||c0f941ca|O Holy Night",
        "o-little-town-of-bethlehem": "2|50 25||df64ca47|O Little Town of Bethlehem",
        "o-sacred-head-now-wounded": "4|50 48||57ae3f98|O Sacred Head, Now Wounded",
        "o-the-beautiful-treasure": "4|50 42||90de3722|O the Beautiful Treasure",
        "ode-to-joy": "5|45 45||c049d235|Ode to Joy",
        "oh-how-lovely": "5|60 55||2e417628|Oh, How Lovely Is the Evening (round)",
        "oh-que-amigo-nos-es-cristo": "1|55 40||f1f22f8e|Oh, qué amigo nos es Cristo",
        "once-in-royal-davids-city": "1|50 55||389f231f|Once in Royal David's City",
        "oy-chanukah": "2|62 55||c932416f|Oy Chanukah",
        "pastores-a-belen": "4|50 28||b2c850e5|Pastores a Belén",
        "praise-to-the-lord": "5|42 53||f3258f41|Praise to the Lord, the Almighty",
        "red-red-rose": "place|50 35||65fd1788|My Love Is Like a Red, Red Rose",
        "rex-tremendae-mozart": "1|55 25||aafef3ed|Rex tremendae (Mozart Requiem)",
        "riu-riu-chiu": "4|65 40||28cb615a|Riu, Riu, Chiu",
        "row-row-row": "6|62 55||cfd4bea5|Row, Row, Row Your Boat (round)",
        "sakura-sakura": "1|42 45||4761b0e1|Sakura Sakura",
        "santo-santo-santo": "1|55 45||126c8146|Santo, santo, santo",
        "see-amid-the-winters-snow": "1|50 50||b564508f|See Amid the Winter's Snow",
        "shall-we-gather": "5|55 50||3a99bded|Shall We Gather at the River",
        "shchedryk": "1|60 45||3d76b1fd|Shchedryk",
        "shema-yisrael": "3|60 45||4a1f7e5e|Shema Yisrael",
        "shenandoah": "3|50 56||24762c36|Shenandoah",
        "shoshanat-yaakov": "5|55 50||ae48ed7c|Shoshanat Yaakov|Painted from Ludvig Messmann's watercolor, 1890, Göteborgs stadsmuseum, CC BY 4.0",
        "silent-night": "1|35 51||46de4fde|Silent Night",
        "simple-gifts": "5|50 50||d15c4249|Simple Gifts",
        "since-by-man-came-death": "1|50 55||467aaef4|Since by Man Came Death",
        "skye-boat-song": "2|62 46||8bd311ce|The Skye Boat Song",
        "so-nimm-denn-meine-haende": "1|55 70||3af6add3|So nimm denn meine Hände",
        "spanish-ladies": "4|55 36||63a44166|Spanish Ladies",
        "standing-on-the-promises": "1|40 40||1908aa5f|Standing on the Promises",
        "star-spangled-banner": "1|55 48||e2812a47|The Star-Spangled Banner",
        "steal-away": "2|55 45||eaf39bec|Steal Away",
        "surely-he-hath-borne-our-griefs": "1|55 50||4133d0e6|Surely He Hath Borne Our Griefs",
        "sweet-adeline": "4|55 50||7b1fc5f1|Sweet Adeline",
        "swing-low": "3|60 42||8497b124|Swing Low, Sweet Chariot",
        "the-first-noel": "4|45 55||5cd71652|The First Noel",
        "the-holly-and-the-ivy": "place|50 35||e9bef547|The Holly and the Ivy",
        "the-lord-bless-you": "5|50 50||a1590907|The Lord Bless You and Keep You",
        "the-strife-is-oer": "5|35 35||1fd7c935|The Strife Is O'er, the Battle Done",
        "the-twelve-days-of-christmas": "1|50 60||3ecc4fa1|The Twelve Days of Christmas",
        "the-water-is-wide": "3|45 38||a344ea72|The Water Is Wide",
        "thine-be-the-glory": "4|60 40||a003275d|Thine Be the Glory",
        "three-blind-mice": "5|45 50||565ae940|Three Blind Mice (round)",
        "tis-so-sweet-to-trust-in-jesus": "1|45 60||d4f06d9f|'Tis So Sweet to Trust in Jesus",
        "twinkle-twinkle-little-star": "1|62 42||89f5fd7f|Twinkle, Twinkle, Little Star",
        "tzur-mishelo": "6|45 35||1a240714|Tzur Mishelo",
        "unto-us-is-born-a-son": "1|50 45||3c483414|Unto Us Is Born a Son",
        "wade-in-the-water": "3|42 38||0fc91b42|Wade in the Water",
        "we-gather-together": "3|60 30||9dd16638|We Gather Together",
        "we-three-kings": "5|40 50||57d1ae3e|We Three Kings of Orient Are",
        "wenn-ich-einmal-soll-scheiden": "4|64 55||5cbf6616|Wenn ich einmal soll scheiden|Painted from an engraving after Julius Gottheil; photo of the sheet by Thomas Voßbeck (CC BY)",
        "wer-hat-dich-so-geschlagen": "3|45 55||35bd967c|Wer hat dich so geschlagen",
        "were-you-there": "3|24 42||ab715eca|Were You There",
        "what-a-friend-we-have-in-jesus": "1|48 58||f3cf3764|What a Friend We Have in Jesus",
        "what-child-is-this": "1|60 45||e568b91c|What Child Is This?",
        "when-i-survey-the-wondrous-cross": "5|42 42||56b79212|When I Survey the Wondrous Cross",
        "while-shepherds-watched": "1|48 42||3963336a|While Shepherds Watched Their Flocks",
        "white-coral-bells": "5|50 45||00643e1b|White Coral Bells (round)",
        "who-will-bow-and-bend": "3|45 50||ea790bb4|Who Will Bow and Bend",
        "wie-lieblich-sind-deine-wohnungen": "4|78 40||32680989|Wie lieblich sind deine Wohnungen",
        "will-ye-no-come-back-again": "5|50 50||e0d1b866|Will Ye No Come Back Again?",
        "with-cat-like-tread": "5|50 50||cf53152e|With Cat-like Tread",
        "worthy-is-the-lamb": "1|36 36||a37d28ff|Worthy Is the Lamb",
        "ye-banks-and-braes": "1|51 49||6a1ae19f|Ye Banks and Braes o' Bonnie Doon",
    };
    // fly_song_paintings.py: end

    /** A song's painting, `{ src(size), focus, wide, tall, name, credit }`, or null. `size`: 480, 960, 1440, 'wide-1440' or 'tall-960'; `wide` is that one's focus, null without one; `tall`: it has one painted for a phone held upright; `credit`, where the license asks for one, or null. */
    function of(id) {
        var name = String(id || '').replace(/-uk$/, '');
        var line = Object.prototype.hasOwnProperty.call(SONGS, name) ? SONGS[name].split('|') : null;
        if (!line) return null;
        var at = function (spot) { return spot ? spot.split(' ').map(Number).join('% ') + '%' : null; };
        return { src: function (size) { return '/song-media/' + name + '/' + line[0] + '-wc-' + size + '.webp?v=' + line[3]; }, focus: at(line[1]), wide: at(line[2]), tall: line[0] === 'place', name: line[4], credit: line[5] || null };
    }

    /** Even dice, so a sheet is torn the same way each time. */
    function dice(seed) {
        return function () {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
        };
    }
    /** A wandering line of `n` steps, -1 to 1: broad bends with finer ones on them. */
    function wander(n, roll, broad) {
        var knots = [broad, broad / 3, broad / 9, 1].map(function (step) {
            var row = [];
            for (var i = 0; i <= n / step + 2; i++) row.push(roll() * 2 - 1);
            return { step: step, row: row };
        });
        var out = [];
        for (var i = 0; i <= n; i++) {
            var y = 0;
            knots.forEach(function (knot, k) {
                var at = i / knot.step;
                var f = at - Math.floor(at);
                f = f * f * (3 - 2 * f);
                y += (knot.row[Math.floor(at)] * (1 - f) + knot.row[Math.floor(at) + 1] * f) * [0.56, 0.26, 0.12, 0.06][k];
            });
            out.push(y);
        }
        return out;
    }
    var round = function (n) { return Math.round(n * 10) / 10; };
    /** A torn shape `w` by `h`, its edge about `m` in from the sides. */
    function torn(w, h, m, seed) {
        var roll = dice(seed);
        var step = 5;
        var path = [];
        [[m, m, 1, 0, w - 2 * m], [w - m, m, 0, 1, h - 2 * m], [w - m, h - m, -1, 0, w - 2 * m], [m, h - m, 0, -1, h - 2 * m]].forEach(function (side) {
            var n = Math.floor(side[4] / step);
            var line = wander(n, roll, 14);
            for (var i = 1; i < n; i++) {
                var soft = Math.min(1, Math.min(i, n - i) / 4); // a corner is rounded off
                var out = m * (0.75 * line[i] * soft + 0.9 * (1 - soft) * (1 - soft));
                path.push(round(side[0] + side[2] * i * step - side[3] * out) + ' ' + round(side[1] + side[3] * i * step + side[2] * out));
            }
        });
        return 'M' + path.join('L') + 'Z';
    }
    var SVG = 'http://www.w3.org/2000/svg';
    function drawn(w, h, paths) {
        var svg = document.createElementNS(SVG, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;overflow:visible';
        paths.forEach(function (looks) {
            var path = document.createElementNS(SVG, 'path');
            for (var name in looks) path.setAttribute(name, looks[name]);
            svg.appendChild(path);
        });
        return svg;
    }
    function layer(css) {
        var el = document.createElement('div');
        el.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;' + css;
        return el;
    }

    function fitted(image, spot) {
        image.alt = '';
        image.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;max-width:none;object-fit:cover;object-position:' + spot;
        return image;
    }
    /** The song's name on a slip of paper, low down. */
    function slip(name) {
        var el = document.createElement('div');
        var low = window.innerHeight < 500;
        el.style.cssText = 'position:absolute;left:50%;bottom:' + (low ? '9%' : '11%') + ';transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:min(86%,560px);padding:' + (low ? '14px 30px 15px' : '20px 38px 22px') + ';text-align:center;color:#3b2c2a;filter:drop-shadow(0 6px 10px rgba(52,38,50,0.34))';
        var words = document.createElement('p');
        words.style.cssText = 'position:relative;margin:0;font:800 ' + (low ? 26 : Math.min(40, Math.max(26, window.innerWidth * 0.078))) + 'px/1.12 Alegreya,Georgia,serif;text-wrap:balance'; // i18n-ignore: styles
        words.setAttribute('translate', 'no');
        words.appendChild(document.createTextNode(name));
        el.appendChild(words);
        return el;
    }
    function cut(el) {
        var w = el.offsetWidth;
        var h = el.offsetHeight;
        if (!w) return; // inside the game there's none to see
        if (el.firstChild.tagName === 'svg') el.removeChild(el.firstChild);
        el.insertBefore(drawn(w, h, [{ d: torn(w, h, 7, 61), fill: '#fbf5e8' }]), el.firstChild);
    }

    function painting(image, spot, name) {
        var w = window.innerWidth;
        var h = window.innerHeight;
        var edge = Math.round(h * EDGE);
        var roll = dice(29);
        // The wet edge, wandering across: what's over it is washed away.
        var n = 60;
        var line = wander(n, roll, 22).map(function (y, i) { return round((i / n) * w) + ' ' + round(edge * (0.5 + 0.46 * y)); });
        var shape = 'M' + line.join('L');
        var el = layer('overflow:hidden;opacity:0;pointer-events:none');
        el.setAttribute('data-fly-painting', '');
        el.setAttribute('aria-hidden', 'true');
        var falls = layer('top:' + -edge + 'px;height:' + (h + edge) + 'px;overflow:hidden;will-change:transform');
        var mask = "url(\"data:image/svg+xml," + encodeURIComponent('<svg xmlns="' + SVG + '" width="' + w + '" height="' + (h + edge) + '"><filter id="s" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3"/></filter><path filter="url(#s)" d="' + shape + 'L' + (w + 40) + ' ' + (h + edge + 40) + 'L-40 ' + (h + edge + 40) + 'Z"/></svg>') + "\")"; // i18n-ignore: a drawing
        falls.style.webkitMaskImage = falls.style.maskImage = mask;
        falls.style.webkitMaskSize = falls.style.maskSize = '100% 100%';
        var stays = layer('top:' + edge + 'px;height:' + h + 'px;will-change:transform');
        stays.appendChild(fitted(image, spot));
        var m = Math.max(9, Math.min(20, Math.min(w, h) * 0.034));
        var hole = torn(w, h, m, 17);
        stays.appendChild(drawn(w, h, [{ d: 'M-2 -2H' + (w + 2) + 'V' + (h + 2) + 'H-2Z' + hole, 'fill-rule': 'evenodd', fill: '#f6f0e2' }, { d: hole, fill: 'none', stroke: 'rgba(92,66,58,0.2)', 'stroke-width': 1.4 }]));
        // Where it's wet, the color has run out of it: the edge is paler than what's on either side.
        var wet = drawn(w, edge, [{ d: shape, fill: 'none', stroke: '#fffaf0', 'stroke-width': edge * 0.42, 'stroke-opacity': 0.55 }, { d: shape, fill: 'none', stroke: '#fffdf6', 'stroke-width': edge * 0.13, 'stroke-opacity': 0.85 }]);
        wet.style.height = edge + 'px';
        wet.style.filter = 'blur(' + Math.round(edge * 0.07) + 'px)';
        wet.style.opacity = 0;
        falls.appendChild(stays);
        falls.appendChild(wet);
        el.appendChild(falls);
        var said = name ? slip(name) : null;
        if (said) el.appendChild(said);
        return { el: el, falls: falls, stays: stays, wet: wet, said: said, way: h + edge };
    }

    var api = window.stackapellaPaper;
    var up = null; // the one that's there
    var going = null; // the one being washed away
    var turn = 0;
    var last = null; // the song whose painting was asked for last

    function away(one) { if (one.el.parentNode) one.el.parentNode.removeChild(one.el); }
    /** A slip of paper under the start's own title, which has a painting of any color behind it: once it's there, as large as it is. */
    function backs(one, tries) {
        var title = document.querySelector('[data-kite-name] > div');
        if (up !== one || !tries) return;
        if (!title || !title.offsetWidth) return void setTimeout(function () { backs(one, tries - 1); }, 40); // for the page, never audio
        var at = title.getBoundingClientRect();
        var moved = new DOMMatrix(getComputedStyle(title.closest('[data-kite-intro]')).transform).m42; // it rises into place
        var side = Math.min(26, Math.max(6, at.left - 6));
        var el = document.createElement('div');
        el.style.cssText = 'position:absolute;left:' + (at.left - side) + 'px;top:' + (at.top - moved - 9) + 'px;width:' + (at.width + 2 * side) + 'px;height:' + (at.height + 18) + 'px;filter:drop-shadow(0 4px 7px rgba(52,38,50,0.28))';
        el.appendChild(drawn(at.width + 2 * side, at.height + 18, [{ d: torn(at.width + 2 * side, at.height + 18, 6, 43), fill: '#fbf5e8' }]));
        one.el.appendChild(el);
        one.back = el;
        if (el.animate) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease' });
    }
    /** The start is there: it stands on the painting, and the slip with the name is taken away, for the start says it. */
    function under(one) {
        if (one.under) return;
        one.under = true;
        // Between the game's picture and its start, where the game has a place for it (js/views/kite.js).
        var place = document.querySelector('[data-kite-painting]');
        if (place) {
            one.el.style.position = 'absolute';
            one.el.style.zIndex = '';
            place.appendChild(one.el);
        }
        backs(one, 25);
        if (one.said.animate) one.said.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'both' });
        else one.said.style.opacity = 0;
    }
    /** The start is there (`taken`: the live picture is, too): with that it's washed away, from the top down, under whatever stands on it. */
    function wash() {
        turn++; // one still on its way isn't shown
        if (!api.on()) { // the game is left, and one being washed away with it
            if (going) away(going);
            going = null;
            return drop();
        }
        var one = up;
        if (!one) return;
        under(one);
        if (!api.taken) return;
        up = null;
        going = one;
        var gone = function () { away(one); };
        if (!one.el.animate) return gone();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return void one.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: STILL, delay: AFTER, fill: 'both' }).finished.then(gone, gone);
        var goes = { duration: WASHES, delay: AFTER, easing: 'cubic-bezier(0.36, 0.06, 0.5, 1)', fill: 'both' };
        if (one.back) one.back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, delay: AFTER + 110, fill: 'both' });
        one.wet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: AFTER, fill: 'both' });
        one.stays.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + -one.way + 'px)' }], goes);
        one.falls.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + one.way + 'px)' }], goes).finished.then(gone, gone);
    }
    function drop() {
        if (up) away(up);
        up = null;
    }

    /** The larger file laid over the first, sent for once the game has all of its own: never a file in their way. */
    function sharpen(one, first, src, spot) {
        if (up !== one) return;
        if (!api.made && !api.hushed) return void setTimeout(function () { sharpen(one, first, src, spot); }, 120); // for a file, never audio
        var sharp = new Image();
        sharp.fetchPriority = 'low';
        sharp.src = src;
        sharp.decode().then(function () {
            if (up !== one) return; // gone, or going
            one.stays.insertBefore(fitted(sharp, spot), first.nextSibling);
            if (sharp.animate) sharp.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SHARPENS });
        }, function () {
            if (window.console) console.info('The song\'s painting stays as it came');
        });
    }

    /** `sheet`: the paper it's for. Nothing's shown on another, nor once the start is there; with `inside`, another song chosen in the game, whose start is there at once, until its land is. */
    function open(sheet, id, inside) {
        var mine = ++turn;
        last = id;
        if (!inside) drop();
        var its = api.paintingOf(id);
        var slow = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || '')); // the game alone is enough to wait for
        if (!its || slow) return drop();
        var tall = window.innerHeight > window.innerWidth;
        var wide = !tall && its.wide;
        var whole = tall && its.tall;
        var spot = whole ? '50% 50%' : wide || its.focus;
        var first = new Image();
        first.fetchPriority = 'high';
        first.src = its.src(whole ? 'tall-480' : wide ? 'wide-960' : 480);
        first.decode().then(function () {
            if (mine !== turn || api.sheet() !== sheet || (inside ? api.taken : api.hushed)) return;
            var before = up;
            var one = (up = painting(first, spot, its.name));
            sheet.parentNode.insertBefore(one.el, sheet.nextSibling);
            one.el.style.position = 'fixed';
            one.el.style.zIndex = 39; // over the paper, under the game
            cut(one.said);
            if (document.fonts) document.fonts.load('800 32px Alegreya', its.name).then(function () { cut(one.said); }, function () { /* the page's own face, then */ }); // i18n-ignore: a face
            one.el.style.opacity = 1;
            if (inside) {
                one.said.style.display = 'none';
                under(one);
            }
            var there = function () { if (before) away(before); };
            if (one.el.animate) one.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: COMES, easing: 'ease-out' }).finished.then(there, there);
            else there();
            sharpen(one, first, its.src(whole ? 'tall-960' : tall ? 960 : wide ? 'wide-1440' : 1440), spot);
            setTimeout(function () {
                if (up !== one || one.under) return;
                var line = document.createElement('p');
                line.style.cssText = 'position:relative;margin:4px 0 0;font:600 16px/1.3 Figtree,-apple-system,system-ui,sans-serif;color:#8a2a1c'; // i18n-ignore: styles
                line.setAttribute('data-fly-slow', '');
                line.appendChild(document.createTextNode(api.waits()));
                one.said.appendChild(line);
                cut(one.said);
            }, Math.max(0, SLOW - (Date.now() - api.laidAt))); // a wait for the page, never audio
        }, function () {
            if (mine === turn) drop();
            if (window.console) console.info('The song\'s painting did not load: the opening is without it');
        });
    }

    api.covers = function () { return !!up; };
    api.paintingOf = of;
    api.opens = open;
    api.wash = wash;
    /** Another land inside the game, for `id`: another song's own painting is under its start until that's there; the same song's isn't shown again. */
    api.chosen = function (sheet, id) {
        if (id !== (last || api.asked())) open(sheet, id, true);
    };
    if (api.sheet() && api.first && !api.hushed && api.asked) open(api.sheet(), api.asked());
})();
