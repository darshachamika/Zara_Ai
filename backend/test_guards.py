import unittest
import guards
from concurrent.futures import ThreadPoolExecutor


class CheckoutTests(unittest.TestCase):
    def test_api(self):
        message = {"messages":[{"role":"user","content":"tea"}]}
        self.assertTrue(guards.valid(message))
        self.assertFalse(guards.valid(dict(message,checkout=True)))
        self.assertFalse(guards.valid({"messages":[{"role":"system","content":"x"}]}))
        self.assertNotIn(guards.CREATE,guards.READ)
        self.assertIsNone(guards.payment("https://kapruka.com.invalid/pay"))
        self.assertTrue(guards.payment("https://www.kapruka.com/pay"))
        with ThreadPoolExecutor(4) as pool:
            self.assertEqual(sum(pool.map(guards.reserve,["same-request"]*10)),1)
        self.assertEqual(sum(guards.limited("test") for i in range(16)),1)
