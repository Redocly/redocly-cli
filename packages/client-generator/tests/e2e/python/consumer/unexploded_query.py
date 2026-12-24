# Runtime check for array query parameters in the generated Python SDK. Run by
# python/unexploded-query.test.ts with:
#   python3 unexploded_query.py <folder-with-generated-client.py>
# The client sends through an httpx mock transport, so the request is checked as sent.
import sys

import httpx

sys.path.insert(0, sys.argv[1])
import client

sent = []


def handler(request):
    sent.append(request)
    return httpx.Response(200, json={"orders": []})


api = client.Client(http_client=httpx.Client(transport=httpx.MockTransport(handler)))
statuses = [client.OrderStatus.PLACED, client.OrderStatus.PREPARING]

# `explode: false` sends the array as one value, with a literal comma; the default
# repeats the key.
api.list_orders(status=statuses, tag=["a", "b"])
assert sent[-1].url.query == b"tag=a&tag=b&status=placed,preparing", sent[-1].url

# The pagination wrappers send it the same way.
list(api.list_orders_items(status=statuses))
assert sent[-1].url.query == b"status=placed,preparing", sent[-1].url

print("UNEXPLODED_QUERY_OK")
