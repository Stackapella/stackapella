<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;

/** The leak check's look at symlinks (tool/outside-links.sh), on a repository made for it and thrown away. */
final class OutsideLinksTest extends TestCase
{
    private string $repo;

    protected function setUp(): void
    {
        parent::setUp();
        $this->repo = sys_get_temp_dir().'/outside-links-'.bin2hex(random_bytes(6));
        mkdir($this->repo.'/server/public', 0o777, true);
        $this->git('init', '-q');
    }

    protected function tearDown(): void
    {
        (new Process(['rm', '-rf', $this->repo]))->mustRun();
        parent::tearDown();
    }

    public function test_a_link_out_of_the_repository_is_named_and_one_inside_it_passes(): void
    {
        file_put_contents($this->repo.'/server/a.txt', 'a');
        symlink('../a.txt', $this->repo.'/server/public/inside');
        symlink('server/a.txt', $this->repo.'/also inside');
        $this->assertSame([0, ''], $this->check());

        // To this machine's own folder, over the top, and over the top and back in by the checkout's name.
        symlink('/home/somebody/app/media', $this->repo.'/server/public/media');
        symlink('../../../elsewhere', $this->repo.'/server/public/over the top');
        symlink('../'.basename($this->repo).'/server/a.txt', $this->repo.'/round');
        $this->assertSame([1, 'round -> ../'.basename($this->repo)."/server/a.txt\nserver/public/media -> /home/somebody/app/media\nserver/public/over the top -> ../../../elsewhere\n"], $this->check());
    }

    /**
     * @return array{int|null, string} its exit code and what it says, once everything there is committed
     */
    private function check(): array
    {
        $this->git('add', '-A');
        $this->git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'Test');
        $process = new Process(['sh', dirname(__DIR__, 2).'/tool/outside-links.sh'], $this->repo);
        $process->run();

        return [$process->getExitCode(), $process->getOutput()];
    }

    private function git(string ...$arguments): void
    {
        (new Process(['git', ...$arguments], $this->repo))->mustRun();
    }
}
