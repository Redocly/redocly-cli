<?php

// Calls operations whose parameters are named like the variables of a generated method
// body (`op`, `query`, `base`). Run by php/client.test.ts with the folder of the generated
// client and the server base URL.

declare(strict_types=1);

use LocalNameParamsApi\{Client, Config};

require $argv[1] . '/client.php';

$client = new Client(new Config(serverUrl: $argv[2]));
$client->getThing('t/1', query: 'q1');
iterator_to_array($client->listItemsItems(base: 'b1'));

echo "PHP_LOCAL_NAMES_OK\n";
