<?php

declare(strict_types=1);

// The parts every email shares (resources/views/emails/layout.blade.php): the brand, the link box
// and the footer, which says who it went to and why.
return [
    'brand' => 'Stackapella',
    // The game skin (App\Support\Mail\EmailSkin): the small label over the heading.
    'game' => ['hud' => 'Player 1'],
    'paste' => 'Button not working? Paste this into your browser:',
    'sent_to' => 'Sent to :email because :because. Questions? Just reply.',
    'sent_you' => 'Sent to you because :because.',
    'because' => [
        'default' => 'of something you did on Stackapella',
        'admin' => 'you\'re one of Stackapella\'s admins',
    ],
    // Every email's footer link (App\Support\Mail\MailUnsubscribe) and the page it opens (Hillel, 2026-12-06): an email
    // sent unasked turns off its own kind; one they asked for turns off everything they didn't ask for.
    'unsubscribe' => 'Turn off these emails',
    'unsubscribe_all' => 'Turn off emails you didn\'t ask for',
    'off' => [
        'title' => 'Turn off these emails?',
        'title_all' => 'Turn off emails you didn\'t ask for?',
        'ask' => 'We\'ll stop sending you :kind. You can turn them back on in Settings.',
        'ask_all' => 'We\'ll stop every email you didn\'t ask for. What you ask for, like a sign-in link or a receipt, still comes.',
        'ask_address' => 'We\'ll stop emailing this address, except for what you ask for.',
        'button' => 'Turn them off',
        'button_all' => 'Turn off everything I didn\'t ask for',
        'done_title' => 'Done',
        'done' => 'We won\'t send you :kind any more. You can turn them back on in Settings.',
        'done_all' => 'We won\'t send you emails you didn\'t ask for. What you ask for, like a sign-in link or a receipt, still comes.',
        'done_address' => 'We won\'t email this address again, except for what you ask for.',
        'kinds' => [
            'sign_in' => 'emails about new sign-ins and changes to your account',
            'lessons' => 'lesson reminders',
            'choir' => 'emails when your AI choir is ready',
            'ideas' => 'emails about voices on your tunes',
            'requests' => 'emails when a song you asked for is ready',
            'billing' => 'plan and payment reminders',
            'notices' => 'notices about your account',
            'news' => 'news from Stackapella',
        ],
    ],
];
