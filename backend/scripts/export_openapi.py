"""Write the OpenAPI document so the frontend can generate its typed client."""

import json
import sys

from noshow_api.main import app

json.dump(app.openapi(), sys.stdout, ensure_ascii=False, indent=2)
sys.stdout.write("\n")
