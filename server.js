const express = require("express");
const cors = require("cors");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const app = express();
const PORT = 3000;

const GOOGLE_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbyPEy3z0-e-M4QVcplHYcaCUEf1N7jQR7YsGASLorXD2HPF9-_PNQZG8ut8CCKBVBWI6g/exec";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Generate a short confirmation ID like TRU-A1B2C3
function generateConfirmationId() {
  const hex = uuidv4().replace(/-/g, "").substring(0, 6).toUpperCase();
  return `TRU-${hex}`;
}

// POST /api/checkin
app.post("/api/checkin", async (req, res) => {
  try {
    const body = req.body;
    const confirmationId = generateConfirmationId();
    const timestamp = new Date().toLocaleString("en-US", {
      timeZone: "America/Los_Angeles",
    });

    // Build payload matching Google Sheet columns exactly:
    // Timestamp | Email Address | Do you have a Refrigerated Trailer? |
    // First Name | Last Name | Driver's License Number |
    // Tractor US DOT OR Carrier Name | Tractor License Plate Number |
    // Company of Trailer | Trailer License Plate Number | PO Number
    const dotOrCarrier = [body.usDotNumber, body.carrierName]
      .filter(Boolean)
      .join(" / ");

    const sheetPayload = {
      timestamp,
      email: "",
      hasTRU: "Yes",
      firstName: body.firstName || "",
      lastName: body.lastName || "",
      driversLicense: body.driversLicense || "",
      dotOrCarrier: dotOrCarrier,
      tractorPlate: body.tractorPlate || "",
      trailerOwner: body.trailerOwner || "",
      trailerPlate: body.trailerPlate || "",
      poNumber: body.poNumber || "",
    };

    // Send to Google Sheet
    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sheetPayload),
      redirect: "follow",
    });

    if (!response.ok) {
      console.error("Google Sheets error:", response.status, await response.text());
    }

    res.json({
      success: true,
      confirmationId,
      timestamp,
    });
  } catch (err) {
    console.error("Check-in error:", err);
    // Still return success to the kiosk so the driver gets their gate pass
    // even if the sheet write fails
    res.json({
      success: true,
      confirmationId: generateConfirmationId(),
      timestamp: new Date().toLocaleString("en-US", {
        timeZone: "America/Los_Angeles",
      }),
    });
  }
});

app.listen(PORT, () => {
  console.log(`Kiosk server running on http://localhost:${PORT}`);
});
