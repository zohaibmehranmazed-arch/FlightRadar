
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.request import urlopen, Request
from urllib.error import HTTPError
from urllib.parse import urlsplit
from datetime import datetime, timezone
import json



class RadarServer(BaseHTTPRequestHandler):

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
        self.end_headers()

    def do_GET(self):

        path = urlsplit(self.path).path

        # ==================================
        # 1. AIRCRAFT INFORMATION
        # ==================================

        if path.startswith("/aircraft/"):

            icao24 = path.rsplit("/", 1)[-1].upper()

            if (
                len(icao24) != 6
                or not all(c in "0123456789ABCDEF" for c in icao24)
            ):
                self.send_json({"error": "Invalid ICAO24 code"}, 400)
                return

            try:

                url = f"https://hexdb.io/api/v2/aircraft/{icao24}"

                request = Request(
                    url,
                    headers={"User-Agent": "MehranFlightRadar/1.0"}
                )

                with urlopen(request, timeout=15) as response:
                    data = json.loads(response.read())

                print("Aircraft lookup successful:", icao24)

                self.send_json(data)

            except HTTPError as error:

                print("HexDB HTTP error:", error.code)

                self.send_json({
                    "error": f"HexDB returned HTTP {error.code}"
                }, 502)

            except Exception as error:

                print("Aircraft lookup error:", error)

                self.send_json({
                    "error": str(error)
                }, 502)

            return

        # ==================================
        # 2. OPENSKY LIVE FLIGHTS
        # ==================================

        if path == "/flights":

            try:

                url = "https://opensky-network.org/api/states/all"

                with urlopen(url, timeout=30) as response:
                    data = json.loads(response.read())

                received_at = datetime.now(
                    timezone.utc
                ).isoformat()

                states = data.get("states") or []

                result_data = {
                    "source": "OpenSky Network",
                    "received_at": received_at,
                    "snapshot_time": data.get("time"),
                    "aircraft_count": len(states),
                    "states": states
                }

                print("OpenSky data received:", received_at)
                print("Aircraft:", len(states))

                self.send_json(result_data)

            except Exception as error:

                print("OpenSky error:", error)

                self.send_json({
                    "error": str(error),
                    "source": "OpenSky Network"
                }, 502)

            return

        # ==================================
        # 3. UNKNOWN ADDRESS
        # ==================================

        self.send_json({
            "error": "Endpoint not found"
        }, 404)


# ======================================
# START SERVER
# ======================================

PORT = int(os.environ.get("PORT", 8000))

server = HTTPServer(
    ("0.0.0.0", PORT),
    RadarServer
)

print("MEHRAN FLIGHT RADAR SERVER ONLINE 😎")
print("Port:", PORT)

server.serve_forever()

print("YOUR CODE IS RUNNING 😎")
print("Flight data: http://127.0.0.1:8000/flights")
print("Aircraft lookup: http://127.0.0.1:8000/aircraft/4b0293")

server.serve_forever()
