{{-- The two-column FAQ (design-rules.md, "Site style": "The FAQ is two columns"): "Questions" as a label on the left, the
     questions on the right under the 1.5 px ink rule, each a <details> with "+" in a soft disc. `faq` is a list of
     [question, answer]; `label` the left label; `id` the heading's id; `open`, the first one stands open. --}}
@props(['faq' => [], 'label' => null, 'id' => 'faq-h', 'open' => false])
@if (! empty($faq))
    <section class="s-wrap sx-sec sx-faq" aria-labelledby="{{ $id }}">
        <h2 id="{{ $id }}" class="sx-label">{{ $label ?? __('site.tools.index.faq') }}</h2>
        <div class="sx-faq-list">
            @foreach ($faq as [$question, $answer])
                <details{{ $open && $loop->first ? ' open' : '' }}>
                    <summary>{{ $question }}<span class="sx-faq-disc" aria-hidden="true"><span class="sx-faq-plus">+</span><span class="sx-faq-minus">&minus;</span></span></summary>
                    <p>{{ $answer }}</p>
                </details>
            @endforeach
        </div>
    </section>
@endif
