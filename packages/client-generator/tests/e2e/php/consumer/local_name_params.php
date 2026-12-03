<?php

// Calls operations whose parameters and properties are named like variables of the
// generated code (`op`, `query`, `base`, `this`). Run by php/client.test.ts with the folder
// of the generated client and the server base URL.

declare(strict_types=1);

use LocalNameParamsApi\{Client, Config};

require $argv[1] . '/client.php';

$client = new Client(new Config(serverUrl: $argv[2]));
$thing = $client->getThing('t/1', query: 'q1', this_: 't1');
if ($thing->this_ !== 'x') {
    fwrite(STDERR, "the property named this should hydrate\n");
    exit(1);
}
iterator_to_array($client->listItemsItems(base: 'b1'));

echo "PHP_LOCAL_NAMES_OK\n";
