<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\AuditLog;
use App\Models\Flag;
use App\Models\FlagUser;
use App\Models\User;
use App\Support\Usage\Plans;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * The switches for an attack and the features that ship dark (config/flags.php), read from the
 * `flags` table so changing one never needs a deploy. Scoped per request: the table is read at
 * most once per request or job.
 */
final class Flags
{
    /** The value of a feature in early access. */
    public const EARLY = 'plus';

    /** @var array<string, string>|null */
    private ?array $values = null;

    /**
     * Every flag with its definition, value and stored row (null if it was never changed), in the
     * order of config/flags.php, for the admin.
     *
     * @return list<array{name: string, definition: array{kind: string, values: list<string>, pauses?: string, default?: string, early?: bool}, value: string, row: Flag|null}>
     */
    public function all(): array
    {
        $rows = Flag::query()->with('updater')->get()->keyBy('name');
        $this->values = $rows->map(static fn (Flag $flag): string => $flag->value)->all();

        return array_values(array_map(
            fn (string $name): array => ['name' => $name, 'definition' => $this->definition($name), 'value' => $this->value($name), 'row' => $rows->get($name)],
            array_keys((array) config('flags')),
        ));
    }

    public function exists(string $name): bool
    {
        return array_key_exists($name, (array) config('flags'));
    }

    /**
     * The flag's value: one of its `values`; when it was never set, its `default` (a switch that ships on, part_limit),
     * else the first ("off").
     */
    public function value(string $name): string
    {
        $definition = $this->definition($name);
        $this->values ??= Flag::query()->pluck('value', 'name')->map(static fn (mixed $v): string => (string) $v)->all();
        $value = $this->values[$name] ?? null;
        $default = $definition['default'] ?? null;

        return $value !== null && in_array($value, $definition['values'], true) ? $value : ($default !== null && in_array($default, $definition['values'], true) ? $default : $definition['values'][0]);
    }

    /** On for everyone: a feature in early access isn't, so a page for anyone never shows it (onFor does, per person). */
    public function on(string $name): bool
    {
        return $this->value($name) !== $this->definition($name)['values'][0] && ! $this->early($name);
    }

    /**
     * Whether a feature is in early access now (docs/plus-value-plan.md, feature 11): its switch is at `plus`, for a switch
     * that says it may be (`early` in config/flags.php). A head start for Plus, never a permanent gate.
     */
    public function early(string $name): bool
    {
        return ($this->definition($name)['early'] ?? false) && $this->value($name) === self::EARLY;
    }

    /**
     * The features in early access now, by name; none is the usual case, and then nothing offers or mentions early access.
     *
     * @return list<string>
     */
    public function inEarlyAccess(): array
    {
        return array_values(array_filter(array_map('strval', array_keys((array) config('flags'))), $this->early(...)));
    }

    /**
     * A dark feature: on for everyone, on for a Plus member who tries new features early while it's in early access, or
     * turned on for this person first.
     */
    public function onFor(string $name, ?User $user): bool
    {
        if ($this->on($name)) {
            return true;
        }

        if ($user === null) {
            return false;
        }

        if ($this->early($name) && (bool) ($user->getAttributes()['early_access'] ?? false) && app(Plans::class)->isPlus($user)) {
            return true;
        }

        // An account's own switches read once a request, all together (Flags is scoped): a page asks about several.
        $mine = $this->forAccount[(int) $user->getKey()] ??= array_values(array_map('strval', FlagUser::query()->where('user_id', $user->getKey())->pluck('flag')->all()));

        return in_array($name, $mine, true);
    }

    /** @var array<int, list<string>> each account's own switches, read this request */
    private array $forAccount = [];

    /** An account's own switches changed (FlagUser): read them afresh. */
    public function forgetAccounts(): void
    {
        $this->forAccount = [];
    }

    /**
     * The switch that pauses a feature (`pauses` in config/flags.php), if it's on.
     */
    public function pausing(string $feature): ?string
    {
        /** @var array<string, array{kind: string, values: list<string>, pauses?: string, default?: string, early?: bool}> $all */
        $all = (array) config('flags');

        foreach ($all as $name => $definition) {
            if (($definition['pauses'] ?? null) === $feature && $this->on($name)) {
                return $name;
            }
        }

        return null;
    }

    /**
     * Change a flag, audit-logged with the reason. Callers in admin check sudo and the admin role.
     */
    public function set(string $name, string $value, ?User $actor, string $reason, ?string $ip = null): void
    {
        $definition = $this->definition($name);

        if (! in_array($value, $definition['values'], true)) {
            throw new InvalidArgumentException("[{$value}] isn't a value of the flag [{$name}].");
        }

        $before = $this->value($name);

        DB::transaction(function () use ($name, $value, $actor, $reason, $before, $ip): void {
            // One statement, so two changes at the same moment can't both insert the row.
            Flag::query()->upsert(
                [['name' => $name, 'value' => $value, 'reason' => $reason, 'updated_by' => $actor?->getKey(), 'created_at' => now(), 'updated_at' => now()]],
                ['name'],
                ['value', 'reason', 'updated_by', 'updated_at'],
            );
            AuditLog::record('flag.'.$name, null, $actor, before: ['value' => $before], after: ['value' => $value], reason: $reason, ip: $ip);
        });

        if ($this->values !== null) {
            $this->values[$name] = $value;
        }
    }

    /**
     * @return array{kind: string, values: list<string>, pauses?: string, default?: string, early?: bool}
     */
    public function definition(string $name): array
    {
        /** @var array<string, array{kind: string, values: list<string>, pauses?: string, default?: string, early?: bool}> $all */
        $all = (array) config('flags');

        // Looked up by key, never by config('flags.'.$name): a dotted name would reach inside one.
        return $all[$name] ?? throw new InvalidArgumentException("No flag named [{$name}] in config/flags.php.");
    }
}
