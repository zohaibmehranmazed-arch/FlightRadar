
// ==========================================
// MEHRAN FLIGHT RADAR
// ==========================================


// ==========================================
// 1. MAP SETUP
// ==========================================

const map = L.map('map', {
    preferCanvas: true
}).setView([20, 0], 2);


// ==========================================
// 2. DARK MAP3
// ==========================================

L.tileLayer(
    'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_5pln_1_28040fa2896a7e6f344c50a0',
    {
        attribution: '&copy; OpenStreetMap &copy; CARTO'
    }
).addTo(map);


// ==========================================
// 3. API URL
// ==========================================

const url = 'https://flightradar-6qwd.onrender.com/flights';


// ==========================================
// 4. AIRCRAFT STORAGE
// ==========================================

const aircraft = new Map();

const aircraftInfoCache = new Map();


// ==========================================
// 5. AIRCRAFT INFORMATION LOOKUP
// ==========================================

async function getAircraftInfo(icao24) {

    const id = icao24.toUpperCase();

    if (aircraftInfoCache.has(id)) {
        return aircraftInfoCache.get(id);
    }

    try {

        const response = await fetch(
    `https://flightradar-6qwd.onrender.com/aircraft/${id}`
);

        if (!response.ok) {
            console.error("Aircraft lookup HTTP error:", response.status);
            return null;
        }

        const data = await response.json();

        console.log("HEXDB AIRCRAFT DATA:", data);

        aircraftInfoCache.set(id, data);

        return data;

    } catch (error) {

        console.error("Aircraft lookup failed:", error);

        return null;
    }
}


// ==========================================
// 6. CANVAS SETUP
// ==========================================

const canvas = document.createElement('canvas');

const ctx = canvas.getContext('2d');

canvas.style.position = 'absolute';

canvas.style.pointerEvents = 'none';


// ==========================================
// 7. CANVAS AIRCRAFT LAYER
// ==========================================

const CanvasAircraftLayer = L.Layer.extend({

    onAdd: function (map) {

        this._map = map;

        map.getPanes().overlayPane.appendChild(canvas);

        map.on('move zoom resize', this._reset, this);

        this._reset();
    },


    onRemove: function (map) {

        L.DomUtil.remove(canvas);

        map.off('move zoom resize', this._reset, this);
    },


    _reset: function () {

        const size = this._map.getSize();

        const topLeft = this._map.containerPointToLayerPoint([0, 0]);

        L.DomUtil.setPosition(canvas, topLeft);

        const pixelRatio = window.devicePixelRatio || 1;

        canvas.width = size.x * pixelRatio;

        canvas.height = size.y * pixelRatio;

        canvas.style.width = size.x + 'px';

        canvas.style.height = size.y + 'px';

        ctx.setTransform(
            pixelRatio, 0,
            0, pixelRatio,
            0, 0
        );

        this._draw();
    },


    _draw: function () {

        if (!this._map) return;

        const size = this._map.getSize();

        ctx.clearRect(0, 0, size.x, size.y);

        for (const plane of aircraft.values()) {

            const point = this._map.latLngToContainerPoint([
                plane.latitude,
                plane.longitude
            ]);

            if (
                point.x < -30 ||
                point.y < -30 ||
                point.x > size.x + 30 ||
                point.y > size.y + 30
            ) continue;

            ctx.save();

            ctx.translate(point.x, point.y);

            ctx.rotate(plane.heading * Math.PI / 180);

            // Aircraft silhouette

            ctx.beginPath();

            ctx.moveTo(0, -11);
            ctx.lineTo(2, -3);
            ctx.lineTo(9, 2);
            ctx.lineTo(9, 4);
            ctx.lineTo(2, 2);
            ctx.lineTo(2, 8);
            ctx.lineTo(5, 11);
            ctx.lineTo(5, 12);
            ctx.lineTo(0, 11);
            ctx.lineTo(-5, 12);
            ctx.lineTo(-5, 11);
            ctx.lineTo(-2, 8);
            ctx.lineTo(-2, 2);
            ctx.lineTo(-9, 4);
            ctx.lineTo(-9, 2);
            ctx.lineTo(-2, -3);

            ctx.closePath();

            ctx.fillStyle = '#ffffff';

            ctx.fill();

            ctx.strokeStyle = '#111820';

            ctx.lineWidth = 0.8;

            ctx.stroke();

            ctx.restore();
        }
    },


    redraw: function () {

        this._draw();
    }

});


// Add aircraft layer

const planeLayer = new CanvasAircraftLayer();

planeLayer.addTo(map);


// ==========================================
// 8. REDRAW AIRCRAFT
// ==========================================

function drawAircraft() {

    planeLayer.redraw();
}


// ==========================================
// 9. AIRCRAFT CLICK DETECTION
// ==========================================

map.on('click', async function (event) {

    let nearestPlane = null;

    let nearestDistance = 18;

    for (const plane of aircraft.values()) {

        const point = map.latLngToContainerPoint([
            plane.latitude,
            plane.longitude
        ]);

        const distance = point.distanceTo(event.containerPoint);

        if (distance < nearestDistance) {

            nearestDistance = distance;

            nearestPlane = plane;
        }
    }

    if (!nearestPlane) return;


    // Loading popup

    const popup = L.popup()
        .setLatLng([
            nearestPlane.latitude,
            nearestPlane.longitude
        ])
        .setContent("Loading aircraft information...")
        .openOn(map);


    // Get aircraft information

    const info = await getAircraftInfo(nearestPlane.icao24);


    // Make sure this popup is still active

    if (!map.hasLayer(popup)) return;


    // Get aircraft photograph

    const photo =
        info?.images?.full ||
        info?.images?.thumbnail ||
        null;

    console.log("Aircraft photo URL:", photo);


    // Display aircraft information

    popup.setContent(`

        <div style="
            width:260px;
            font-family:Arial,sans-serif;
            color:#222;
        ">

            ${photo ? `

                <img
                    src="${photo}"
                    style="
                        width:100%;
                        border-radius:8px;
                        display:block;
                        margin-bottom:10px;
                    "
                    alt="Aircraft photo"
                    onerror="this.style.display='none';"
                >

            ` : `

                <div style="
                    padding:20px;
                    background:#eee;
                    border-radius:8px;
                    text-align:center;
                    margin-bottom:10px;
                ">
                    No aircraft photo available
                </div>

            `}

            <h3 style="margin:5px 0 10px;">

                ${info?.registration || nearestPlane.icao24}

            </h3>

            <p>
                <b>Manufacturer:</b>
                ${info?.manufacturer || "Unknown"}
            </p>

            <p>
                <b>Aircraft type:</b>
                ${info?.type || "Unknown"}
            </p>

            <p>
                <b>Owner:</b>
                ${info?.registered_owner || "Unknown"}
            </p>

            <hr>

            <p>
                <b>Callsign:</b>
                ${nearestPlane.callsign || "Unknown"}
            </p>

            <p>
                <b>Country:</b>
                ${nearestPlane.country || "Unknown"}
            </p>

            <p>
                <b>ICAO24:</b>
                ${nearestPlane.icao24}
            </p>

        </div>

    `);

});


// ==========================================
// 10. FETCH FLIGHTS
// ==========================================

let isFetching = false;

async function fetchFlights() {

    if (isFetching) return;

    isFetching = true;

    try {

        console.log("Fetching aircraft...");

        const response = await fetch(url);

        if (!response.ok) {

            throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();


        if (data.error) {

            throw new Error(data.error);
        }

        if (!Array.isArray(data.states)) {

            throw new Error("Invalid aircraft data received.");
        }


        // API information

        console.log(
            "Data source:",
            data.source || "OpenSky Network"
        );

        console.log(
            "Snapshot time:",
            data.snapshot_time
                ? new Date(data.snapshot_time * 1000)
                : "Unavailable"
        );

        console.log(
            "Received at:",
            data.received_at || "Not provided"
        );

        console.log(
            "Aircraft from API:",
            data.aircraft_count ?? data.states.length
        );

        console.log(
            "First 5 aircraft:",
            data.states.slice(0, 5)
        );


        const seenAircraft = new Set();


        // Process aircraft

        data.states.forEach(flight => {

            const icao24 = flight[0];

            const callsign = flight[1]?.trim() || "Unknown";

            const country = flight[2] || "Unknown";

            const positionTime = flight[3];

            const longitude = flight[5];

            const latitude = flight[6];

            const altitude = flight[7];

            const speed = flight[9];

            const heading = flight[10] ?? 0;


            // Position age

            const positionAge = positionTime != null

                ? Math.max(
                    0,
                    Math.round(Date.now() / 1000 - positionTime)
                )

                : null;


            // Validate aircraft position

            if (
                !icao24 ||
                latitude == null ||
                longitude == null ||
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) return;


            seenAircraft.add(icao24);


            // Aircraft popup details

            const popup = `

                <b>Flight:</b> ${callsign}<br>

                <b>ICAO24:</b> ${icao24}<br>

                <b>Country:</b> ${country}<br>

                <b>Altitude:</b> ${
                    altitude != null
                        ? Math.round(altitude) + " m"
                        : "N/A"
                }<br>

                <b>Speed:</b> ${
                    speed != null
                        ? Math.round(speed * 3.6) + " km/h"
                        : "N/A"
                }<br>

                <b>Heading:</b> ${
                    flight[10] != null
                        ? Math.round(heading) + "°"
                        : "Unknown"
                }<br>

                <b>Position age:</b> ${
                    positionAge != null
                        ? positionAge + " seconds"
                        : "Unknown"
                }

            `;


            // Store aircraft

            aircraft.set(icao24, {

                icao24,

                callsign,

                country,

                latitude,

                longitude,

                heading,

                positionAge,

                popup

            });

        });


        // Remove aircraft missing from latest response

        for (const icao24 of aircraft.keys()) {

            if (!seenAircraft.has(icao24)) {

                aircraft.delete(icao24);
            }
        }


        // Redraw aircraft

        drawAircraft();


        // Update counter

        const counter = document.getElementById("flightCount");

        if (counter) {

            counter.textContent = aircraft.size;
        }


        // Update connection status

        const status = document.getElementById("connection");

        if (status) {

            status.textContent = "LIVE DATA RECEIVED";
        }


        console.log("Aircraft displayed:", aircraft.size);


    } catch (error) {

        console.error("Flight radar error:", error);

        const status = document.getElementById("connection");

        if (status) {

            status.textContent = "CONNECTION ERROR";
        }

    } finally {

        isFetching = false;
    }

}


// ==========================================
// 11. REDRAW WHEN MAP MOVES
// ==========================================

map.on('moveend zoomend', drawAircraft);


// ==========================================
// 12. FIRST FETCH
// ==========================================

fetchFlights();


// ==========================================
// 13. AUTO REFRESH
// ==========================================

// Refresh every 10 minutes

setInterval(fetchFlights, 600000);
