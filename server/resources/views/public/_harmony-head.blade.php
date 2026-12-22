{{-- What a shared harmony's link shows in a message: `meta` (contract/api.md, "Public pages"). Its page's and a flight's. --}}
<meta name="description" content="{{ $meta['description'] }}">
<meta property="og:type" content="music.song">
<meta property="og:site_name" content="{{ __('meta.brand') }}">
<meta property="og:title" content="{{ $meta['title'] }}">
<meta property="og:description" content="{{ $meta['description'] }}">
<meta property="og:url" content="{{ $meta['url'] }}">
<meta property="og:image" content="{{ $meta['image'] }}">
<meta property="og:image:width" content="{{ $meta['imageWidth'] }}">
<meta property="og:image:height" content="{{ $meta['imageHeight'] }}">
<meta property="og:image:alt" content="{{ $meta['imageAlt'] }}">
<meta property="og:audio" content="{{ $meta['audio'] }}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{{ $meta['title'] }}">
<meta name="twitter:description" content="{{ $meta['description'] }}">
<meta name="twitter:image" content="{{ $meta['image'] }}">
<meta name="twitter:image:alt" content="{{ $meta['imageAlt'] }}">
