<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Mail\Account\SignInLinkMail;
use App\Mail\Account\TrialEnding;
use App\Models\User;
use App\Support\Mail\EmailSkin;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Account emails wear the recipient's skin (Hillel: "style user emails depending on the game mode
 * settings"): game once they choose it, else serious (game is opt-in since 2026-12-14), serious for an address with no account, and the
 * plain text the same either way.
 */
final class EmailSkinTest extends TestCase
{
    use RefreshDatabase;

    public function test_everyone_gets_the_one_look_whatever_their_account_chose_before(): void
    {
        // Queued encrypted: the links in them sign in, reset or confirm.
        $this->assertInstanceOf(ShouldBeEncrypted::class, new SignInLinkMail('token'));

        User::factory()->create(['email' => 'ana@example.com', 'appearance' => [...User::APPEARANCE_DEFAULT, 'skin' => 'game']]);
        User::factory()->create(['email' => 'ben@example.com', 'appearance' => null]);
        // Their address and their own link out of our email: the rest is the same to the byte.
        $html = static fn (string $to): string => str_replace($to, 'someone', (string) preg_replace('#/unsubscribe/email/[^"]+#', '/unsubscribe', (string) (new SignInLinkMail('token'))->to($to)->render()));

        $this->assertStringContainsString('/unsubscribe"', $html('ben@example.com'));
        $this->assertSame($html('ben@example.com'), $html('ana@example.com'));
        $this->assertStringNotContainsString((string) __('emails.game.hud'), $html('ana@example.com'));
        $this->assertStringNotContainsString('Bungee', $html('ana@example.com'));
    }

    public function test_the_button_and_links_take_the_accent_tuned_to_each_card_and_always_read_at_aa(): void
    {
        User::factory()->create(['email' => 'ana@example.com', 'appearance' => [...User::APPEARANCE_DEFAULT, 'skin' => 'game', 'accent' => 'violet']]);

        $this->assertStringContainsString('#7853c5', (new SignInLinkMail('token'))->to('ana@example.com')->render());
        // No account, or no accent: the skin's own.
        $this->assertStringContainsString('#0f6e66', (new SignInLinkMail('token'))->to('nobody@example.com')->render());

        $appearances = [null, ['accent' => 'amber'], ['accent' => 'custom', 'customAccent' => '#e6e600'], ['accent' => 'custom', 'customAccent' => '#101010'], ['accent' => 'custom', 'customAccent' => 'nope']];
        foreach ([EmailSkin::GAME, EmailSkin::SERIOUS] as $skin) {
            foreach ($appearances as $appearance) {
                $p = EmailSkin::palette($skin, $appearance);
                $this->assertGreaterThanOrEqual(4.5, EmailSkin::contrast($p['button'], $p['buttonText']), $skin.' '.json_encode($appearance));
                $this->assertGreaterThanOrEqual(4.5, EmailSkin::contrast($p['link'], $p['card']), $skin.' '.json_encode($appearance));
            }
        }
    }

    public function test_an_email_fetches_no_font_and_its_bold_words_take_its_text_colour(): void
    {
        $html = (new SignInLinkMail('token'))->to('nobody@example.com')->render();
        $this->assertStringContainsString('Your sign-in link', $html);
        // No web font: nothing is fetched when it opens.
        $this->assertStringNotContainsString('fonts.googleapis', $html);
        $this->assertStringNotContainsString('@font-face', $html);

        $trial = (new TrialEnding('1 November'))->to('ana@example.com')->render();
        $this->assertStringContainsString('Your trial ends soon', $trial);
        $this->assertStringContainsString('color:#2e2924;">1 November</strong>', $trial);
    }
}
