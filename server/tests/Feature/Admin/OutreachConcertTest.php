<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Actions\Outreach\Concerts;
use App\Enums\TemplateAccess;
use App\Models\OutreachMessage;
use App\Models\OutreachTarget;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Pages\SongParts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Repertoire matching (docs/targeted-marketing-plan.md, item 2): an organization carries its upcoming concert and the
 * library songs it sings; the repertoire draft names them with their part pages; it goes out automatically only once
 * Hillel has said yes to its words, inside the 5 a day and 6 to 3 weeks before the concert.
 */
final class OutreachConcertTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['admin.report_timezone' => 'Europe/London']);
        $this->travelTo(Carbon::parse('2027-02-16 10:00:00', 'Europe/London')); // a Tuesday
        config(['outreach.from' => 'hillel@hello.example.com', 'outreach.token' => 'token', 'outreach.account_id' => 'account', 'outreach.daily_cap' => 5]);
        Mail::fake();
        $this->actingAsAdmin();
    }

    private function song(string $slug, string $title): Template
    {
        $template = Template::factory()->create(['slug' => $slug, 'title' => $title, 'access' => TemplateAccess::Free]);
        $data = [...(array) TemplateVersion::factory()->make()->data, 'title' => $title, 'licence' => ['words' => 'Public domain', 'tune' => 'Public domain']];
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))]);
        $template->forceFill(['current_version_id' => $version->id])->save();

        return $template->refresh();
    }

    /**
     * @param  array<string, mixed>  $concert
     */
    private function add(array $concert): TestResponse
    {
        return $this->postJson('/api/admin/outreach', ['name' => 'St Cecilia Chorale', 'group' => 'church', 'country' => 'gb', 'contact' => 'music@stcecilia.example.com',
            'source' => 'https://stcecilia.example.com/contact', 'angle' => 'repertoire', 'concert' => $concert]);
    }

    public function test_the_draft_names_the_concert_and_links_each_part_page_and_waits_for_hillels_yes(): void
    {
        $song = $this->song('the-call', 'The Call');
        $this->assertTrue(SongParts::hasPages($song));
        $parts = SongParts::parts($song);

        // Only a library song with part pages can be named.
        $this->add(['title' => 'Easter Evensong', 'date' => '2027-03-28', 'url' => 'https://stcecilia.example.com/music', 'pieces' => [['song' => 'not-ours', 'source' => 'https://stcecilia.example.com/music']]])
            ->assertUnprocessable()->assertJsonValidationErrors('concert.pieces.0.song');
        $made = $this->add(['title' => 'Easter Evensong', 'date' => '2027-03-28', 'url' => 'https://stcecilia.example.com/music', 'pieces' => [['song' => 'the-call', 'source' => 'https://stcecilia.example.com/music#programme']]])->assertCreated();
        $this->assertMatchesContract($made, 'admin.outreach.create', 201);
        $made->assertJsonPath('data.concert.title', 'Easter Evensong')->assertJsonPath('data.concert.pieces.0.title', 'The Call')
            ->assertJsonPath('data.concert.pieces.0.parts.0.url', Hosts::public('/songs/the-call/'.$parts[0]['key']))
            // Six to three weeks before.
            ->assertJsonPath('data.sendNotBefore', '2027-02-14')->assertJsonPath('data.sendBy', '2027-03-07');
        $target = OutreachTarget::query()->sole();

        $draft = $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertCreated();
        $this->assertMatchesContract($draft, 'admin.outreach.drafts.create', 201);
        $message = OutreachMessage::query()->sole();
        $this->assertSame('Learning parts for The Call, for your Easter Evensong', $message->subject);
        $this->assertStringContainsString('St Cecilia Chorale is singing The Call at Easter Evensong on Sunday 28 March.', $message->body);
        foreach ($parts as $part) {
            $this->assertStringContainsString($part['name'].': '.Hosts::public('/songs/the-call/'.$part['key']), $message->body);
        }
        $this->assertStringNotContainsString('?ref=', $message->body);

        // Never automatically until Hillel says yes to its words; then within the cap like any other.
        app(Flags::class)->set('outreach_autosend', 'on', null, 'Hillel: auto send 5 a day');
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        Mail::assertNothingSent();
        app(Flags::class)->set(Concerts::FLAG, 'on', null, 'Hillel: yes to the repertoire email');
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        $this->assertNotNull($message->refresh()->sent_at);
    }

    public function test_without_a_concert_there_is_no_repertoire_draft_and_a_concert_can_be_cleared(): void
    {
        $this->song('the-call', 'The Call');
        $this->postJson('/api/admin/outreach', ['name' => 'Bare Choir', 'group' => 'church', 'angle' => 'repertoire'])->assertCreated();
        $target = OutreachTarget::query()->sole();
        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertConflict()->assertJsonPath('code', 'outreach_concert_needed');

        // Undated: no window set, and the draft says no day.
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => ['title' => 'Spring Concert', 'url' => 'https://bare.example.com/events', 'pieces' => [['song' => 'the-call', 'source' => 'https://bare.example.com/events']]]])
            ->assertOk()->assertJsonPath('data.concert.date', null)->assertJsonPath('data.sendBy', null);
        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertCreated();
        $this->assertStringContainsString('Bare Choir is singing The Call at Spring Concert.', OutreachMessage::query()->sole()->body);

        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => null])->assertOk()->assertJsonPath('data.concert', null);
    }
}
