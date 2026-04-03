
const BASE_URL = "http://localhost:3000"; // change if your backend runs elsewhere
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2OWNlMDdhYTQ0OGVmYmJlNTNkODc0NzIiLCJ1c2VybmFtZSI6ImplcnJ5IiwiZW1haWwiOiJqZXJyeUBnbWFpbC5jb20iLCJpYXQiOjE3NzUxOTU4MTEsImV4cCI6MTc3NTgwMDYxMX0.2FRm-WnS4HoAtWQO1nMvhBrvQlzQa9cR_qbxQZ0MD-0";
const SCREENING_ID = "69cf5dbe4544fdb640202e55";

/**
 * test-race-condition.js
 *
 * Purpose:
 * Test booking race-condition handling for:
 * POST /api/bookings
 *
 * Current backend strategy being tested:
 * - Backend normalizes seat numbers
 * - Backend rejects duplicate seats inside the same request
 * - Backend inserts sold seats directly into BookingSeat (no temporary reservation)
 * - MongoDB unique index on (screening, seatNumber) for sold seats enforces conflict
 * - Duplicate key / seat conflict should return HTTP 409
 *
 * How to run:
 * 1. Make sure your backend server is already running
 * 2. Replace BASE_URL, TOKEN, and SCREENING_ID below
 * 3. Make sure the chosen seat numbers actually exist in that screening's hall
 * 4. Run:
 *      node test-race-condition.js
 *
 * Notes:
 * - This script assumes your booking endpoint requires Bearer auth
 * - This script uses Node 18+ built-in fetch
 * - If you use older Node, install node-fetch and uncomment the require line below
 */

// Uncomment this if your Node version is below 18:
// const fetch = require("node-fetch");



/**
 * IMPORTANT:
 * Use seat numbers that actually exist in your hall layout
 * and are currently unsold.
 */
const TEST_SEATS = {
  SAME_SINGLE: ["A1"],

  DIFFERENT_SINGLE_A: ["A2"],
  DIFFERENT_SINGLE_B: ["A3"],

  OVERLAP_MULTI_A: ["A4", "A5"],
  OVERLAP_MULTI_B: ["A4", "A5"],

  NON_OVERLAP_MULTI_A: ["B1", "B2"],
  NON_OVERLAP_MULTI_B: ["C1", "C2"],

  DUPLICATE_INSIDE_REQUEST: ["H1", "H1"],
  
  // Deterministic partial-write probe:
  // 1) Prebook PROBE_CONFLICT_SEAT
  // 2) Send [PROBE_FREE_SEAT, PROBE_CONFLICT_SEAT]
  // Expected on non-transaction flow:
  // - API returns 409
  // - PROBE_FREE_SEAT can still be inserted as sold
  // ideal case: Request [F1, F2] should fail with 409 (because F2 already sold).
  // F2 stays sold (from prebook), F1 stays available
  PROBE_FREE_SEAT: "F1",
  PROBE_CONFLICT_SEAT: "F2",

};

const CONTACT = {
  fullName: "Race Test Customer",
  mobile: "+65 9000 0000",
  email: "race-test@example.com",
};

function validateConfig() {
  if (TOKEN === "PASTE_YOUR_BEARER_TOKEN_HERE") {
    throw new Error("Please replace TOKEN with a real Bearer token.");
  }

  if (SCREENING_ID === "PASTE_SCREENING_OBJECT_ID_HERE") {
    throw new Error("Please replace SCREENING_ID with a real screening id.");
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 
 * Sends one booking request to POST /api/bookings
 */
async function createBookingRequest(seatNumbers, label) {
  const startedAt = Date.now();

  try {
    const response = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
      },
      body: JSON.stringify({
        screeningId: SCREENING_ID,
        seatNumbers,
        fullName: CONTACT.fullName,
        mobile: CONTACT.mobile,
        email: CONTACT.email,
      }),
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    return {
      label,
      seatNumbers,
      ok: response.ok,
      status: response.status,
      durationMs: Date.now() - startedAt,
      data,
    };
  } catch (error) {
    return {
      label,
      seatNumbers,
      ok: false,
      status: "NETWORK_ERROR",
      durationMs: Date.now() - startedAt,
      error: error.message,
    };
  }
}

async function fetchSeatStatuses() {
  const response = await fetch(`${BASE_URL}/api/screenings/${SCREENING_ID}/seats`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
    },
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch seat statuses: HTTP ${response.status} ${payload?.error?.message || ""}`.trim(),
    );
  }

  const seats = Array.isArray(payload?.data?.seats) ? payload.data.seats : [];
  return new Map(
    seats.map((seat) => [String(seat?.seatNumber || "").toUpperCase(), seat?.status]),
  );
}

function isSeatSold(seatMap, seatNumber) {
  return seatMap.get(String(seatNumber || "").toUpperCase()) === "sold";
}

/**
 * Pretty-print a single result
 */
function printResult(result) {
  console.log(`\n[${result.label}]`);
  console.log(`Seats: ${JSON.stringify(result.seatNumbers)}`);
  console.log(`Status: ${result.status}`);
  console.log(`OK: ${result.ok}`);
  console.log(`Duration: ${result.durationMs}ms`);

  if (result.data) {
    console.log("Response:");
    console.log(JSON.stringify(result.data, null, 2));
  }

  if (result.error) {
    console.log(`Error: ${result.error}`);
  }
}

/** 
 * Run two booking requests concurrently
 */
async function runConcurrentTest(testTitle, seatsA, seatsB) {
  console.log("\n==================================================");
  console.log(`TEST: ${testTitle}`);
  console.log("==================================================");
  console.log("Launching both requests concurrently...");

  const [resultA, resultB] = await Promise.all([
    createBookingRequest(seatsA, "Request A"),
    createBookingRequest(seatsB, "Request B"),
  ]);

  printResult(resultA);
  printResult(resultB);

  return { resultA, resultB };
}

/**
 * Run one normal single request
 */
async function runSingleRequestTest(testTitle, seats) {
  console.log("\n==================================================");
  console.log(`TEST: ${testTitle}`);
  console.log("==================================================");

  const result = await createBookingRequest(seats, "Single Request");
  printResult(result);

  return result;
}

function printExpectation(message) {
  console.log("\nExpected:");
  console.log(message);
}

/**
 * Main test runner
 */
async function main() {
  try {
    validateConfig();

    console.log("Starting booking race-condition test suite...");
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Screening ID: ${SCREENING_ID}`);

    console.log("\nBefore running:");
    console.log("- Make sure the backend server is already running.");
    console.log("- Make sure these seat numbers exist in the hall.");
    console.log("- Make sure these seats are currently unsold unless the test says otherwise.");
    console.log("- If these seats were already bought in a previous run, switch to new seat numbers.");

    /**
     * CASE 1
     * Same seat requested concurrently by two requests.
     *
     * Goal:
     * Prove MongoDB uniqueness enforcement at write time works under concurrency.
     */
    await sleep(300);
    {
      const { resultA, resultB } = await runConcurrentTest(
        "Same single seat concurrently",
        TEST_SEATS.SAME_SINGLE,
        TEST_SEATS.SAME_SINGLE
      );

      printExpectation(
        "- Exactly 1 request should succeed\n" +
        "- Exactly 1 request should fail with 409 Conflict\n" +
        "- This proves same-seat concurrent booking is protected"
      );

      const successCount = [resultA, resultB].filter((r) => r.ok).length;
      const conflictCount = [resultA, resultB].filter((r) => r.status === 409).length;
      console.log(`\nObserved: successCount=${successCount}, conflictCount=${conflictCount}`);
    }

    /**
     * CASE 2
     * Different seats requested concurrently.
     *
     * Goal:
     * Prove unrelated requests do not block each other.
     */
    await sleep(800);
    {
      const { resultA, resultB } = await runConcurrentTest(
        "Different single seats concurrently",
        TEST_SEATS.DIFFERENT_SINGLE_A,
        TEST_SEATS.DIFFERENT_SINGLE_B
      );

      printExpectation(
        "- Both requests should succeed\n" +
        "- There should be no 409 conflict because seats are different"
      );

      const successCount = [resultA, resultB].filter((r) => r.ok).length;
      console.log(`\nObserved: successCount=${successCount}`);
    }

    /**
     * CASE 3
     * Overlapping multi-seat booking requests concurrently.
     * 
     * Goal:
     * Prove overlap is detected at write time.
     *
     * Important:
     * Since your current implementation does NOT use transactions,
     * this test mainly proves overlap detection works.
     * It does NOT prove all-or-nothing atomicity for multiple seats.
     */
    await sleep(800);
    {
      const { resultA, resultB } = await runConcurrentTest(
        "Overlapping multi-seat requests concurrently",
        TEST_SEATS.OVERLAP_MULTI_A,
        TEST_SEATS.OVERLAP_MULTI_B
      );

      printExpectation(
        "- At least one request should fail with 409 Conflict because both include the same seat\n" 
      );

      const conflictCount = [resultA, resultB].filter((r) => r.status === 409).length;
      console.log(`\nObserved: conflictCount=${conflictCount}`);
    }

    /**
     * CASE 4
     * Non-overlapping multi-seat booking requests concurrently.
     *
     * Goal:
     * Prove concurrent multi-seat requests with no overlap can both succeed.
     */
    await sleep(800);
    {
      const { resultA, resultB } = await runConcurrentTest(
        "Non-overlapping multi-seat requests concurrently",
        TEST_SEATS.NON_OVERLAP_MULTI_A,
        TEST_SEATS.NON_OVERLAP_MULTI_B
      );

      printExpectation(
        "- Both requests should succeed\n" +
        "- No 409 conflict expected because the seat groups do not overlap"
      );

      const successCount = [resultA, resultB].filter((r) => r.ok).length;
      console.log(`\nObserved: successCount=${successCount}`);
    }

    /**
     * CASE 5
     * Duplicate seats inside the same request.
     *
     * Goal:
     * Prove backend request validation rejects duplicate seat numbers
     * before or during processing.
     */
    await sleep(800);
    {
      const result = await runSingleRequestTest(
        "Duplicate seats inside same request",
        TEST_SEATS.DUPLICATE_INSIDE_REQUEST
      );

      printExpectation(
        "- Request should fail\n" 
       
      );

      console.log(`\nObserved: status=${result.status}`);
    }

    /**
     * CASE 6
     * Deterministic partial-write probe (no transaction).
     *
     * Goal:
     * Show a request can return 409 while still inserting an earlier seat
     * in the same seat array.
     */
    await sleep(800);
    {
      console.log("\n==================================================");
      console.log("TEST: Deterministic partial-write probe");
      console.log("==================================================");

      const freeSeat = TEST_SEATS.PROBE_FREE_SEAT;
      const conflictSeat = TEST_SEATS.PROBE_CONFLICT_SEAT;
      console.log(`Probe seats => freeSeat=${freeSeat}, conflictSeat=${conflictSeat}`);

      const beforeSeatMap = await fetchSeatStatuses();
      const freeSeatWasSold = isSeatSold(beforeSeatMap, freeSeat);

      if (freeSeatWasSold) {
        console.log(
          `Skipping probe: ${freeSeat} is already sold. Change PROBE_FREE_SEAT to an unsold seat.`,
        );
      } else {
        const conflictSeatWasSold = isSeatSold(beforeSeatMap, conflictSeat);
        if (!conflictSeatWasSold) {
          console.log(`${conflictSeat} is unsold. Prebooking it first...`);
          const prebook = await createBookingRequest(
            [conflictSeat],
            "Prebook Conflict Seat",
          );
          printResult(prebook);
        } else {
          console.log(`${conflictSeat} already sold. Proceeding to probe request...`);
        }

        const probe = await createBookingRequest(
          [freeSeat, conflictSeat],
          "Partial-Write Probe Request",
        );
        printResult(probe);

        const afterSeatMap = await fetchSeatStatuses();
        const freeSeatNowSold = isSeatSold(afterSeatMap, freeSeat);

        printExpectation(
          "- Probe request should return 409 conflict\n" +
          `- Without transaction, ${freeSeat} may still become sold`,
        );
        console.log(
          `\nObserved: probeStatus=${probe.status}, ${freeSeat}SoldAfterProbe=${freeSeatNowSold}`,
        );
      }
    }

  } catch (error) {
    console.error("\nTest suite failed to start.");
    console.error(error.message);
    process.exit(1);
  }
}

main();
