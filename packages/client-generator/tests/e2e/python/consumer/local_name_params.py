# Calls operations whose parameters are named like what a generated method body uses: its
# variables (`op`, `params`, `url`, `base`), and the runtime functions and builtin types it
# names, which move aside as `encode_2`, `cast_2`, `str_2`, `send_2`.
# Run by python/client.test.ts with:
#   python3 local_name_params.py <folder-with-generated-client.py> <server-base-url>
import sys

sys.path.insert(0, sys.argv[1])
import client

api = client.Client(server_url=sys.argv[2])
thing = api.get_thing("t1", params="p1", encode_2="e1", cast_2="c1", str_2="s1")
assert thing.name == "x", thing
items = list(api.list_store_items_items("s1", base="b1", send_2="n1"))
assert len(items) == 2, items

print("PYTHON_LOCAL_NAMES_OK")
