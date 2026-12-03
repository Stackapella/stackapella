<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Http\Hosts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The class licence, self-serve (docs/class-license-plan.md): while a teacher can buy one in the app (schools and
 * class_license on), the music teachers' page says buy it under Class codes, linking there, instead of contact us;
 * with either switch off, it still says contact us.
 */
final class ClassLicenseSiteTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_page_says_contact_us_until_a_teacher_can_buy_one(): void
    {
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        app(Flags::class)->set('schools', 'on', null, 'test');

        $this->get('/for/music-teachers')->assertOk()->assertSee('Ask about a class license')->assertDontSee('Buy a class license');
    }

    public function test_the_page_says_buy_it_in_the_app_while_the_class_license_is_on(): void
    {
        foreach (['choir_seats', 'schools', 'class_license'] as $flag) {
            app(Flags::class)->set($flag, 'on', null, 'test');
        }

        $this->get('/for/music-teachers')->assertOk()->assertSee('Buy a class license')->assertDontSee('Ask about a class license')
            ->assertSee('under Class codes')->assertSee('href="'.e(Hosts::app('/settings/classes')).'"', false);
        $this->get('/es/for/music-teachers')->assertOk()->assertSee('Comprar una licencia de clase')->assertSee('en Códigos de clase');
    }

    public function test_the_place_it_names_is_the_apps_own(): void
    {
        foreach (['en' => 'Class codes', 'es' => 'Códigos de clase'] as $locale => $name) {
            $app = json_decode((string) file_get_contents(dirname(base_path()).'/web/locales/'.$locale.'.json'), true, flags: JSON_THROW_ON_ERROR);
            $this->assertSame($name, $app['school']['classes']['title'], "the app's Class codes page is named {$name} in {$locale}");
        }
    }
}
