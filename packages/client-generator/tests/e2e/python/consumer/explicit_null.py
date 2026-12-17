# Runtime check for null in the request bodies of the generated Python SDK. Run by
# python/explicit-null.test.ts with:
#   python3 explicit_null.py <folder-with-generated-client.py>
# The client sends through an httpx mock transport, so each request is checked as sent.
import json
import sys

import httpx

sys.path.insert(0, sys.argv[1])
import client

sent = []


def handler(request):
    sent.append(request)
    return httpx.Response(200, json={"id": "ord_1"})


api = client.Client(http_client=httpx.Client(transport=httpx.MockTransport(handler)))


def patch(update):
    order = api.update_order("ord_1", update)
    return json.loads(sent[-1].content), order


# A required nullable field sends None as null.
body, order = patch(client.OrderUpdate(note=None))
assert body == {"note": None}, body
# A nullable field that the response does not return stays UNSET.
assert order.note is client.UNSET and not order.note, order

# None on an optional nullable field sends null: JSON Merge Patch removes the pickup time.
body, _ = patch(client.OrderUpdate(note="window seat", pickup_time=None))
assert body == {"note": "window seat", "pickupTime": None}, body

# UNSET, and None on a field that is not nullable, stay out of the request.
body, _ = patch(client.OrderUpdate(note="window seat", table_number=None))
assert body == {"note": "window seat"}, body

print("EXPLICIT_NULL_OK")
