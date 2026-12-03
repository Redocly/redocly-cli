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
    return httpx.Response(200, json=[])


api = client.Client(http_client=httpx.Client(transport=httpx.MockTransport(handler)))
api.list_orders(status=[client.OrderStatus.PLACED, client.OrderStatus.PREPARING], tag=["a", "b"])

# `explode: false` sends the array as one comma-separated value; the default repeats the key.
assert sent[-1].url.params.get_list("status") == ["placed,preparing"], sent[-1].url
assert sent[-1].url.params.get_list("tag") == ["a", "b"], sent[-1].url

print("UNEXPLODED_QUERY_OK")
