// Interpret admin datetime-local inputs, operating hours and day boundaries
// in the cinema's time zone. MongoDB dates and API timestamps remain UTC.
process.env.TZ = "Asia/Singapore";
