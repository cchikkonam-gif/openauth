"""OpenAuth — Python client (standard library only)."""
import json
import platform
import urllib.request
import uuid

OPENAUTH_URL = "https://your-openauth-server.example.com"
APP_ID = "my-app"


def get_device_id() -> str:
    # Stable per-machine id. In a real app, persist a random UUID in your
    # app's config folder instead of deriving it from hardware details.
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, platform.node() or "unknown-device"))


def validate_key(key: str) -> bool:
    payload = json.dumps(
        {"key": key, "deviceId": get_device_id(), "appId": APP_ID}
    ).encode()
    req = urllib.request.Request(
        f"{OPENAUTH_URL}/api/validate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            data = json.loads(res.read())
    except urllib.error.HTTPError as e:
        data = json.loads(e.read() or b"{}")
    if data.get("ok"):
        print("Licensed until", data.get("expiresAt"))
        return True
    print("License check failed:", data.get("error"))
    return False


if __name__ == "__main__":
    validate_key("OPENAUTH-XXXXX-XXXXX-XXXXX-XXXXX")
