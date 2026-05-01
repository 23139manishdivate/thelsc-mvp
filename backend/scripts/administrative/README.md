# Administrative Scripts

These scripts were moved from the root `backend/` directory to declutter the workspace.

## How to Run

Since these scripts often import from the main application (`app`), you need to ensure python can find the `app` module.

Run them from the project root (where `backend/` is visible):

```bash
# Example
export PYTHONPATH=$PYTHONPATH:$(pwd)/backend
python backend/scripts/administrative/check_db.py
```

## Inventory

* `check_db.py`: Quick DB connectivity check.
* `generate_vapid_keys.py`: Generates WebPush keys.
* `clear_test_database.py`: **DANGER** - Wipes the test DB.
* `inspect_db.py`: Inspects table schemas.
* `test_whatsapp_outbound.py`: Sends a direct Meta Cloud API WhatsApp text using configured env vars.
* `run_whatsapp_checks.ps1`: Runs the WhatsApp foundation and route-level test suites, using local workspace deps if present.
