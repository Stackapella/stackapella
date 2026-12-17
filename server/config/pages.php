<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| The public pages
|--------------------------------------------------------------------------
|
| The landing page's stories from the beta singers (docs/go-to-market-plan.md, "Before"): each a
| short quote with the singer's OK, as ['quote' => '...', 'name' => 'Sarah', 'part' => 'Alto'].
| None until they've said yes; the section shows only when there are some.
|
*/

return [
    'stories' => [],

    // The old addresses of lesson pages whose English title changed (App\Support\Pages\Lessons::slugFor): null reads the
    // content's own table, web/course/page-redirects.json ({ "<course>": { "<old slug>": "<new slug>" } }); a test names
    // another file.
    'page_redirects' => null,
];
