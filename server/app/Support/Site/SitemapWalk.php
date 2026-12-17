<?php

declare(strict_types=1);

namespace App\Support\Site;

/**
 * A sitemap check part way (SitemapCheck::start, then step until done): where it is and what it has found so far, small
 * enough to keep between the long worker's slices (CheckSitemapSlice). Its steps are the sitemap's addresses in order,
 * then each page of ours they link to that the sitemap doesn't list. Only what the report needs is kept: a canonical
 * only where it isn't the page itself, and for a linked page the first three pages linking to it and how many do.
 */
final class SitemapWalk
{
    /**
     * @param  list<array{allow: bool, path: string}>  $rules  robots.txt's, for every crawler
     * @param  list<string>  $locs  the sitemap's addresses
     * @param  int  $next  the next step: an address's index, then (from count($locs)) a linked page's
     * @param  array<string, list<array{url: string, detail: string}>>  $problems  by kind, in the order found
     * @param  array<int, string>  $canonicals  by address index: its canonical where it isn't itself, '' where it wasn't a page (off site or not 200)
     * @param  array<string, array{from: list<string>, count: int}>  $linked  pages of ours linked from sitemap pages, not in the sitemap and allowed
     */
    public function __construct(
        public readonly string $base,
        public readonly array $rules,
        public readonly array $locs,
        public int $next = 0,
        public array $problems = [],
        public array $canonicals = [],
        public array $linked = [],
    ) {}

    public function done(): bool
    {
        return $this->next >= count($this->locs) + count($this->linked);
    }

    public function add(string $kind, string $url, string $detail = ''): void
    {
        $this->problems[$kind][] = ['url' => $url, 'detail' => $detail];
    }

    /**
     * @return array{base: string, rules: list<array{allow: bool, path: string}>, locs: list<string>, next: int, problems: array<string, list<array{url: string, detail: string}>>, canonicals: array<int, string>, linked: array<string, array{from: list<string>, count: int}>}
     */
    public function toArray(): array
    {
        return [
            'base' => $this->base,
            'rules' => $this->rules,
            'locs' => $this->locs,
            'next' => $this->next,
            'problems' => $this->problems,
            'canonicals' => $this->canonicals,
            'linked' => $this->linked,
        ];
    }

    /** What toArray kept, or null for anything else (a record from another version, or none). */
    public static function fromArray(mixed $value): ?self
    {
        if (! is_array($value) || ! is_string($value['base'] ?? null) || ! is_int($value['next'] ?? null)) {
            return null;
        }

        foreach (['rules', 'locs', 'problems', 'canonicals', 'linked'] as $key) {
            if (! is_array($value[$key] ?? null)) {
                return null;
            }
        }

        /** @var array{base: string, rules: list<array{allow: bool, path: string}>, locs: list<string>, next: int, problems: array<string, list<array{url: string, detail: string}>>, canonicals: array<int, string>, linked: array<string, array{from: list<string>, count: int}>} $value */
        return new self($value['base'], $value['rules'], $value['locs'], $value['next'], $value['problems'], $value['canonicals'], $value['linked']);
    }
}
