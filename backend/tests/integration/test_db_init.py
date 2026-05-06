import sys
import unittest
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


class DatabaseImportTests(unittest.TestCase):
    def test_database_modules_import_from_src_layout(self):
        from src.core.database import Base, engine
        from src.shared.models import CustomerProfile, MenuItem, Order, OrderItem, User, Vendor

        self.assertIsNotNone(engine)
        self.assertIsNotNone(Base.metadata)
        for model in (User, Vendor, MenuItem, CustomerProfile, Order, OrderItem):
            self.assertIsNotNone(model.__table__)


if __name__ == "__main__":
    unittest.main()
