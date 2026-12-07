<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Testing\PendingCommand;
use Tests\TestCase;

/**
 * `app:emails:render` writes every email to files with made-up people, and sends none.
 */
final class RenderEmailsTest extends TestCase
{
    // Each email passes the opt-out check as it's sent (App\Listeners\MailOptOut), which reads accounts.
    use RefreshDatabase;

    public function test_every_email_is_rendered_to_files_and_none_is_sent(): void
    {
        $dir = storage_path('framework/testing/emails-'.uniqid());

        $command = $this->artisan('app:emails:render', ['dir' => $dir]);
        $this->assertInstanceOf(PendingCommand::class, $command);
        $command->expectsOutputToContain('Rendered 45 emails')->assertSuccessful()->run();

        // Each account email in the game skin too (33 of them); the admin and mudeo emails in one.
        $this->assertCount(33, File::glob($dir.'/*.game.html'));
        $this->assertCount(45 + 33, File::glob($dir.'/*.html'));
        $this->assertCount(45, File::glob($dir.'/*.txt'));
        $this->assertStringContainsString('Continue your game', (string) File::get($dir.'/05-sign-in-link.game.html'));
        $this->assertStringNotContainsString('Continue your game', (string) File::get($dir.'/05-sign-in-link.html'));
        $this->assertStringContainsString('Try Stackapella', (string) File::get($dir.'/00-mudeo-new.html'));
        $this->assertStringContainsString('## 32.', (string) File::get($dir.'/index.md'));
        // Through the array mailer only: nothing left this machine.
        $this->assertSame('array', config('mail.default'));
        File::deleteDirectory($dir);
    }
}
