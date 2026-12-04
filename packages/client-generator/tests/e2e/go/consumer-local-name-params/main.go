// Calls operations whose path parameters are named like what a generated method body uses:
// its variables (`query`, `err`, `base`), package-level names and imported packages
// (`operations`, `url`, `strconv`), and predeclared types (`string`). Built and run by
// go/client.test.ts with the server base URL as the only argument.
package main

import (
	"context"
	"fmt"
	"os"

	client "localnames.test/client"
)

func main() {
	ctx := context.Background()
	api := client.New(client.Config{ServerURL: os.Args[1]})

	if _, err := api.GetThing(ctx, "q1", "e1", "u1", 7); err != nil {
		panic(err)
	}

	count := 0
	api.ListStoreItemsItems(ctx, "b1", "q2", "o1", "s1", nil)(func(_ map[string]any, err error) bool {
		if err != nil {
			panic(err)
		}
		count++
		return true
	})
	if count != 2 {
		panic(fmt.Sprintf("expected 2 items, got %d", count))
	}

	fmt.Println("GO_LOCAL_NAMES_OK")
}
