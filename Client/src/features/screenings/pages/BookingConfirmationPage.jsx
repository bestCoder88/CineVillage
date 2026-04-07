import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fetchBookingById } from "../../../api/fetchBookings";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatDateTime } from "../../../lib/date";
import {
  buildCalendarEvent,
  buildGoogleCalendarUrl,
} from "../../../lib/calendar";
import "../styles/booking-confirmation.css";

function isValidId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

export default function BookingConfirmationPage() {
  const { screeningId } = useParams();
  const [searchParams] = useSearchParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const bookingId = searchParams.get("bookingId") || "";

  useEffect(() => {
    if (!isValidId(screeningId)) {
      setError("Invalid screening id.");
      setLoading(false);
      return;
    }
    if (!isValidId(bookingId)) {
      setError("Invalid booking id.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError("");

    fetchBookingById(bookingId)
      .then((response) => {
        if (!isMounted) return;
        const data = response?.data || null;
        if (!data || String(data.screeningId) !== String(screeningId)) {
          setError("Booking not found.");
          return;
        }
        if (String(data.status || "").toLowerCase() !== "sold") {
          setError("Booking is not completed.");
          return;
        }
        setBooking(data);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || "Failed to load booking confirmation page.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [screeningId, bookingId]);

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;
  if (!booking) return <ErrorMessage message="Booking not found." />;

  const movieTitle = booking.screening?.movie?.title || "Movie";
  const hallName = booking.screening?.hall?.name || "Cinema Hall";
  const seatText =
    Array.isArray(booking.seatNumbers) && booking.seatNumbers.length
      ? booking.seatNumbers.join(", ")
      : "TBC";
  const calendarEvent = buildCalendarEvent({
    title: `${movieTitle} - CineVillage`,
    startAt: booking.screening?.startAt,
    description: `Booking ID: ${booking.bookingId || "-"}\nSeats: ${seatText}`,
    location: `${hallName}, CineVillage`,
  });
  const googleCalendarUrl = buildGoogleCalendarUrl(calendarEvent);

  return (
    <section className="booking-confirmation-page">
      <div className="booking-confirmation-shell">
        <div className="confirmation-icon">✓</div>
        <h1>Booking Confirmed!</h1>
        <p className="confirmation-email">
          Your tickets have been sent to{" "}
          <strong>{booking.customer?.email || "your email"}</strong>
        </p>

        {booking.bookingId ? (
          <p className="confirmation-booking-id">
            Booking ID: <code>{booking.bookingId}</code>
          </p>
        ) : null}

        <div className="confirmation-main-card">
          <div className="confirmation-details-container">
            <h2 className="confirmation-movie-title">
              {booking.screening?.movie?.title || "Movie"}
            </h2>

            <div>
              <span className="confirmation-label">Date & Time</span>
              <p>{formatDateTime(booking.screening?.startAt)}</p>
            </div>
            <div>
              <span className="confirmation-label">Hall</span>
              <p>
                {booking.screening?.hall?.name || "-"} •
                {` ${booking.screening?.hall?.hallType || "Standard"}`}
              </p>
            </div>
            <div>
              <span className="confirmation-label">Seats</span>
              <p>
                {Array.isArray(booking.seatNumbers) &&
                booking.seatNumbers.length
                  ? booking.seatNumbers.join(", ")
                  : "-"}
              </p>
            </div>
            <div>
              <span className="confirmation-label">Total Paid</span>
              <p>${Number(booking.totalPaid || 0).toFixed(2)}</p>
            </div>
          </div>
        </div>

        <div className="confirmation-actions">
          <button
            type="button"
            className="confirmation-btn"
            onClick={() => window.print()}
          >
            Download E-Ticket
          </button>
          <Link
            to="/movies"
            className="confirmation-btn confirmation-btn--muted"
          >
            Back to Home
          </Link>
          {googleCalendarUrl ? (
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noreferrer"
              className="confirmation-btn confirmation-btn--muted"
            >
              Add to Google Calendar
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
