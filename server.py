from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from urllib.parse import urlsplit
from datetime import datetime, timezone
import json
import os


class RadarServer(BaseHTTPRequestHandler):
    USER_AGENT = "MehranFlightRadar/1.0"

    def send_json(self, data, status=200):
        result = json.dumps(data).encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(result)))
        self.end_headers()
        self.wfile.write(result)

    def do_HEAD(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()

    def do_GET(self):
        path = urlsplit(self.path).path
        parts = [p for p in path.split("/") if p]

        # 1. AIRCRAFT INFORMATION
        if len(parts) == 2 and parts[0] == "aircraft":
            icao24 = parts[1].upper()

            if len(icao24) != 6 or not all(c in "0123456789ABCDEF" for c in icao24):
                self.send_json({"error": "Invalid ICAO24 code"}, 400)
                return

            try:
                url = f"https://hexdb.io/api/v2/aircraft/{icao24}"
                request = Request(url, headers={"User-Agent": self.USER_AGENT})

                with urlopen(request, timeout=15) as response:
                    data = json.loads(response.read().decode("utf-8"))

                print("Aircraft lookup successful:", icao24)
                self.send_json(data)

            except HTTPError as error:
                print("HexDB HTTP error:", error.code)
                self.send_json({"error": f"HexDB returned HTTP {error.code}"}, 502)

            except Exception as error:
                print("Aircraft lookup error:", error)
                self.send_json({"error": str(error)}, 502)

            return

        # 2. OPENSKY LIVE FLIGHTS
        if parts == ["flights"]:
            try:
                url = "https://opensky-network.org/api/states/all"
                request = Request(url, headers={"User-Agent": self.USER_AGENT})

                with urlopen(request, timeout=30) as response:
                    data = json.loads(response.read().decode("utf-8"))

                received_at = datetime.now(timezone.utc).isoformat()
                states = data.get("states") or []

                result_data = {
                    "source": "OpenSky Network",
                    "received_at": received_at,
                    "snapshot_time": data.get("time"),
                    "aircraft_count": len(states),
                    "states": states,
                }

                print("OpenSky data received:", received_at)
                print("Aircraft:", len(states))
                self.send_json(result_data)

            except HTTPError as error:
                print("OpenSky HTTP error:", error.code)
                self.send_json(
                    {"error": f"OpenSky returned HTTP {error.code}", "source": "OpenSky Network"},
                    502,
                )

            except Exception as error:
                print("OpenSky error:", error)
                self.send_json({"error": str(error), "source": "OpenSky Network"}, 502)

            return

        # 3. UNKNOWN ADDRESS
        self.send_json({"error": "Endpoint not found"}, 404)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    server = ThreadingHTTPServer(("0.0.0.0", port), RadarServer)

    print("MEHRAN FLIGHT RADAR SERVER ONLINE 😎")
    print("Port:", port)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()
