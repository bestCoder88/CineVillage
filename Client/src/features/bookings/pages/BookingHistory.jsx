import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchMyBookings } from "../../../api/fetchBookings";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatDateTime } from "../../../lib/date";
import "../styles/booking-history.css";

function formatPrice(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

export default function BookingHistory() {
  const [bookings, setBookings] = useState([]);
  const [selectedTab, setSelectedTab] = useState("upcoming");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError("");

    fetchMyBookings(selectedTab)
      .then((response) => {
        if (!isMounted) return;
        setBookings(Array.isArray(response?.data) ? response.data : []);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || "Failed to load booking history.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedTab]);

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;

  return (
    <section className="booking-history-page">
      <div className="booking-history-shell">
        <header className="booking-history-header">
          <h1>My Tickets</h1>
         
        </header>

        <header className="booking-history-tabs" aria-label="Ticket status tabs">
          <button
            type="button"
            className={`booking-history-tab ${selectedTab === "upcoming" ? "is-active" : ""}`}
            onClick={() => setSelectedTab("upcoming")}
          >
            Upcoming
          </button>
          <button
            type="button"
            className={`booking-history-tab ${selectedTab === "completed" ? "is-active" : ""}`}
            onClick={() => setSelectedTab("completed")}
          >
            Completed
          </button>
        </header>

        {!bookings.length ? (
          <section className="booking-history-empty">
            <p>
              {selectedTab === "upcoming"
                ? "You have no upcoming screenings booked yet."
                : "You do not have completed screenings yet."}
            </p>
            {/* <Link to="/movies" className="booking-history-link">
              Browse Movies
            </Link> */}
          </section>
        ) : (
          <div className="booking-history-list">
            {bookings.map((booking) => (
              <article className="booking-history-card" key={booking.bookingId}>
                <div className="booking-history-card-top">
                  <h2>{booking.movieTitle || "Movie"}</h2>
                 
                </div>

                <div className="booking-history-grid">
                  <div>
                    <span className="booking-history-label">Date & Time</span>
                    <p>{formatDateTime(booking.screeningDateTime)}</p>
                  </div>
                  <div>
                    <span className="booking-history-label">Hall</span>
                    <p>{booking.hallName || "-"}</p>
                  </div>
                  <div>
                    <span className="booking-history-label">Seats</span>
                    <p>
                      {Array.isArray(booking.seats) && booking.seats.length
                        ? booking.seats.join(", ")
                        : "-"}
                    </p>
                  </div>
                  <div>
                    <span className="booking-history-label">Total Paid</span>
                    <p>{formatPrice(booking.totalPaid)}</p>
                  </div>
                </div>

                <div className="booking-history-footer">
                  <p>
                    <span className="booking-history-label">Booked At</span>
                    {` ${formatDateTime(booking.createdAt)}`}
                  </p>
                  <Link
                    className="booking-history-link"
                    to={`/bookings/new/${booking.screeningId}/confirmation?bookingId=${booking.bookingId}`}
                  >
                    View Booking
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
