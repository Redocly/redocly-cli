# Runtime check for a nullable object schema in the generated Python SDK. Run by
# python/nullable-object.test.ts with:
#   python3 nullable_object.py <folder-with-generated-client.py>
import sys

sys.path.insert(0, sys.argv[1])
import client

# The nullable object is a class, so it decodes into one.
order = client.decode(client.Order, {"id": "ord_1", "delivery": {"address": "1 Main St"}})
assert isinstance(order.delivery, client.Delivery), order
assert order.delivery.address == "1 Main St", order

# Every reference to it carries the null: a required field and an array item.
order = client.decode(
    client.Order,
    {"id": "ord_1", "delivery": None, "pastDeliveries": [None, {"address": "2 High St"}]},
)
assert order.delivery is None, order
assert order.past_deliveries[0] is None, order
assert isinstance(order.past_deliveries[1], client.Delivery), order

print("NULLABLE_OBJECT_OK")
