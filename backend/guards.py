"""Single-worker limits for the threaded Render service."""
import re
import time
from threading import Lock
from collections import deque
from urllib.parse import urlsplit

lock = Lock()
orders = {}
hits = deque()
READ = {"kapruka_list_categories","kapruka_get_product","kapruka_search_products",
        "kapruka_list_delivery_cities","kapruka_check_delivery","kapruka_get_delivery_quote",
        "kapruka_track_order","add_to_cart","show_checkout_button"}
CREATE = "kapruka_create_order"


def limited(address):
    with lock:
        t = time.monotonic()
        while hits and hits[0][0] <= t - 60:
            hits.popleft()
        if len(hits) >= 90 or sum(ip == address for _,ip in hits) >= 15:
            return True
        hits.append((t,address))
        return False


def reserve(key):
    with lock:
        t = time.monotonic()
        for old in list(orders):
            if orders[old] < t:
                del orders[old]
        if key in orders:
            return False
        orders[key] = t + 900
        return True


def valid(data):
    if not isinstance(data,dict):
        return False
    msgs = data.get("messages")
    if not isinstance(msgs,list) or not 1 <= len(msgs) <= 24:
        return False
    if not all(isinstance(m,dict) and m.get("role") in ("user","assistant")
               and isinstance(m.get("content"),str) and 0 < len(m["content"].strip()) <= 5000 for m in msgs):
        return False
    return msgs[-1]["role"] == "user" and (data.get("checkout",False) is False or
        (data.get("checkout") is True and isinstance(data.get("order_key"),str)
         and bool(re.fullmatch("[a-zA-Z0-9-]{20,80}",data["order_key"]))))


def payment(link):
    url = urlsplit(link)
    if url.scheme == "https" and re.fullmatch(r"(?:[a-z0-9-]+\.)*kapruka\.(com|lk)",url.hostname or ""):
        return link
