<?php

// Calls an operation whose path parameter is a named enum. Run by php/client.test.ts
// with the folder of the generated client and the server base URL.

declare(strict_types=1);

use RedoclyCafe\{Client, Config, TableNumber};

require $argv[1] . '/client.php';

$client = new Client(new Config(serverUrl: $argv[2]));
$table = $client->getTable(TableNumber::from(25));
if ($table->number !== TableNumber::from(25)) {
    fwrite(STDERR, "the table number should hydrate into the enum\n");
    exit(1);
}

echo "PHP_ENUM_PATH_OK\n";
