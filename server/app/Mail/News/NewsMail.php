<?php

declare(strict_types=1);

namespace App\Mail\News;

use App\Mail\Account\AccountMail;

/**
 * News by email, for whoever asked for it ("Email me when there's something new"; Hillel, 2026-12-24). Every email of news
 * extends this, and that alone makes it MailKinds::NEWS: it goes to one address at a time, and only while that account's yes
 * stands (App\Support\Mail\NewsEmails, asked by App\Listeners\MailOptOut as each one goes). None is written yet.
 */
abstract class NewsMail extends AccountMail {}
