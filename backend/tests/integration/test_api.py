import os
import unittest

import requests


BASE_URL = os.getenv("TEST_API_BASE_URL", "http://localhost:8000")


@unittest.skipUnless(
    os.getenv("RUN_LIVE_API_TESTS") == "1",
    "Set RUN_LIVE_API_TESTS=1 to run live API integration checks against a running server.",
)
class LiveApiSmokeTests(unittest.TestCase):
    def test_api_root_responds(self):
        response = requests.get(f"{BASE_URL}/", timeout=10)
        self.assertEqual(response.status_code, 200)


if __name__ == "__main__":
    unittest.main()
