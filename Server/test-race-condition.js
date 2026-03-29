
const BASE_URL = "http://localhost:3000"; // change if your backend runs elsewhere
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2OWM1NDM2ZDZjM2U0ZmUwM2Q1ODAwMmYiLCJ1c2VybmFtZSI6ImN1c3RvbWVyIiwiZW1haWwiOiJjdXN0b21lckBnbWFpbC5jb20iLCJpYXQiOjE3NzQ2NjkwMTEsImV4cCI6MTc3NTI3MzgxMX0.LTo-e7GrWdg5N5Qrd72QdnaugpWJfLjafM94cdqotCg";
const SCREENING_ID = "69c747ee0f75b8f62d23eaf9";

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

/**
 * Print what outcome should be expected
 */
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
     * Example:
     * Request A wants Z4, Z5
     * Request B wants Z5, Z6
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
        "- At least one request should fail with 409 Conflict because both include the same seat\n" +
        "- Depending on your implementation, one request may succeed fully\n" +
        "- Because there is no transaction, you should manually inspect DB if you care about partial inserts"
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
     * Example:
     * ["Z11", "Z11"]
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
        "- Request should fail\n" +
        "- Preferably with 400 Bad Request or your chosen validation error status\n" +
        "- It should NOT succeed"
      );

      console.log(`\nObserved: status=${result.status}`);
    }

  } catch (error) {
    console.error("\nTest suite failed to start.");
    console.error(error.message);
    process.exit(1);
  }
}

main();
