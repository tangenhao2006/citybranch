"""API Gateway HTTP API payload v2 adapter."""
import json
import time
from urllib.parse import parse_qs

import api

_cold_start = True


def handler(event, context):
    global _cold_start
    cold_start, _cold_start = _cold_start, False
    started = time.perf_counter()
    route = "/{unknown}"
    status = 500
    try:
        path = event["rawPath"]
        route = api.route_template(path)
        http = event["requestContext"]["http"]
        result = None
        if http["method"] == "GET":
            # The raw query preserves repeated values and encoded commas. The v2 map
            # joins repeated values with commas, so use it only if raw data is absent.
            raw_query = event.get("rawQueryString")
            params = (parse_qs(raw_query) if raw_query is not None else
                      {name: [value] for name, value in (event.get("queryStringParameters") or {}).items() if value})
            result = api.handle(path, params, event.get("headers") or {}, http.get("sourceIp", ""))
        code, value = result if result is not None else (404, {"error": "Endpoint not found."})
        body, headers = api.json_response(value)
        status = code
        return {"statusCode": status, "headers": headers, "body": body.decode()}
    except Exception:
        # Keep Lambda's native Errors metric without logging request or upstream data.
        raise RuntimeError("CityBranch request failed") from None
    finally:
        print(json.dumps({"route": route, "status": status, "duration_ms": round((time.perf_counter() - started) * 1000, 2),
                          "cold_start": cold_start}), flush=True)
