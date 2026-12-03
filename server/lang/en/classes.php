<?php

declare(strict_types=1);

/*
 * The class licence, self-serve (docs/class-license-plan.md; ai-voice and ai-backend, 2026-12-03): what the place that
 * said "contact us for a class license" says while a teacher can buy one in the app (schools and class_license both on),
 * laid over the page's words (and over seats.php's) by App\Support\Site\Teams, keyed by the full key it changes. An
 * approved teacher buys it under Class codes (the app's own name for /settings/classes), :class_price a class a year, by
 * card or invoice, each adding 60 students. The organizations page keeps "tell us": one invoice for many choirs and classes.
 */
return [
    // Music teachers: the class licence, bought in the app, with a free code for 5 students to try it first.
    'site.for.pages.music-teachers' => ['sections' => [2 => ['body' => 'There are no class groups or class sharing for students under 18: you lead, and each student uses the lessons and songs on their own. Students from 13 can sign up. Once we\'ve approved you as a teacher, a free code for 5 students lets you try it. For a whole class, buy a class license in the app, under Class codes: :class_price a class a year, by card or by invoice, for up to 60 students, each with a year from when they join. You see only how many have joined, never who.', 'link' => ['Buy a class license', ':app_classes']]]],
];
