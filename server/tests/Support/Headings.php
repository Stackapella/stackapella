<?php

declare(strict_types=1);

namespace Tests\Support;

/** A page as its words read: a painted heading's red phrase (App\Support\Site\Title) is an <em> inside it, which a test of its words leaves out. */
final class Headings
{
    public static function plain(string $html): string
    {
        return (string) preg_replace('#<em(?: class="pp-row")?>(.*?)</em>#s', '$1', $html);
    }
}
