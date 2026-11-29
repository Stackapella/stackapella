<?php

declare(strict_types=1);

namespace App\Support\Site;

use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;
use Illuminate\Support\HtmlString;

/**
 * A QR code for a link on a site page, drawn on the server as SVG (bacon/bacon-qr-code, already the second factor's), so
 * a printed handout needs no script: dark squares in the text's colour on a white ground, readable on paper and on screen.
 */
final class QrCode
{
    public static function svg(string $url, int $size = 132): HtmlString
    {
        $svg = (new Writer(new ImageRenderer(new RendererStyle($size, 1), new SvgImageBackEnd)))->writeString($url);
        // The XML prolog off (it can't sit inside a page), and the image named as decoration: its link is printed under it.
        $svg = (string) preg_replace('/^<\?xml[^>]*>\s*/', '', $svg);

        return new HtmlString(preg_replace('/^<svg /', '<svg aria-hidden="true" focusable="false" class="s-set-qr-svg" ', $svg, 1) ?? $svg);
    }
}
