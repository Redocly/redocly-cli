<?php

// Pages through an operation under a path parameter and prints the URL and cursor of every
// request. Run by php/client.test.ts with the folder of the generated client and the method.

declare(strict_types=1);

require $argv[1] . '/client.php';

$requests = [];
$client = new Nested\Client(new Nested\Config(
    serverUrl: 'https://api.example.com',
    middleware: [function (array $request, callable $next) use (&$requests): array {
        $cursor = $request['query']['cursor'] ?? null;
        $requests[] = [$request['url'], $cursor];

        return [
            'status' => 200,
            'timedOut' => false,
            'headers' => [],
            'body' => json_encode(['items' => [['id' => 'i1']], 'next' => $cursor === null ? 'c2' : null]),
        ];
    }],
));

iterator_to_array($client->{$argv[2]}('ord/7'));
echo json_encode($requests);
