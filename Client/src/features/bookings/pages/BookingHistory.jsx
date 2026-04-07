import { useEffect, useMemo, useState } from "react";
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

    return () => { isMounted = false; };
  }, [selectedTab]);

  const orderedBookings = useMemo(() => {
    const normalized = Array.isArray(bookings) ? [...bookings] : [];
    return normalized.sort((left, right) => {
      const leftTime = new Date(left?.screeningDateTime || 0).getTime();
      const rightTime = new Date(right?.screeningDateTime || 0).getTime();
      return selectedTab === "upcoming" ? leftTime - rightTime : rightTime - leftTime;
    });
  }, [bookings, selectedTab]);

  return (
    <section className="booking-history-page">
      <div className="booking-history-shell">
        <header className="booking-history-header">
          <div className="header-content-left">
            <h1>My Tickets</h1>
          </div>
          <div className="booking-history-tabs">
            <button
              type="button"
              className={`tab-link ${selectedTab === "upcoming" ? "is-active" : ""}`}
              onClick={() => setSelectedTab("upcoming")}
            >
              Upcoming
            </button>
            <button
              type="button"
              className={`tab-link ${selectedTab === "completed" ? "is-active" : ""}`}
              onClick={() => setSelectedTab("completed")}
            >
              Completed
            </button>
          </div>
        </header>

        <div className="booking-list-wrapper">
          {loading ? (
            <div className="status-container">
              <Loading />
            </div>
          ) : error ? (
            <div className="status-container">
              <ErrorMessage message={error} />
            </div>
          ) : !orderedBookings.length ? (
            <div className="status-container">
              <p className="empty-text">
                {selectedTab === "upcoming"
                  ? "No upcoming screenings found."
                  : "No completed screening history found."}
              </p>
            </div>
          ) : (
            <div className="booking-list">
              {orderedBookings.map((booking) => (
                <div className="booking-row" key={booking.bookingId}>
                  <div className="row-content">
                    <div className="col-movie">
                      <span className="row-label">Movie</span>
                      <h2>{booking.movieTitle || "Movie Title"}</h2>
                      <p className="sub-detail">{booking.hallName} • {formatDateTime(booking.screeningDateTime)}</p>
                    </div>

                    <div className="col-data">
                      <span className="row-label">Seats</span>
                      <p className="data-text">
                        {Array.isArray(booking.seats) ? booking.seats.join(", ") : "-"}
                      </p>
                    </div>

                    <div className="col-data">
                      <span className="row-label">Amount</span>
                      <p className="data-text">{formatPrice(booking.totalPaid)}</p>
                    </div>

                    <div className="col-data">
                      <span className="row-label">Status</span>
                      <p className={`status-text ${booking.status === 'cancelled' ? 'is-cancelled' : 'is-confirmed'}`}>
                        {booking.status === "cancelled" ? "Cancelled" : "Confirmed"}
                      </p>
                    </div>

                    <div className="col-action">
                      {booking.status === "cancelled" ? (
                        <span className="btn-view btn-view--disabled">Refunded</span>
                      ) : (
                        <Link
                          className="btn-view"
                          to={`/bookings/new/${booking.screeningId}/confirmation?bookingId=${booking.bookingId}`}
                        >
                          View Ticket
                        </Link>
                      )}
                    </div>
                  </div>
                  
                  {booking.status === "cancelled" && (
                    <div className="row-alert">
                      This screening has been cancelled. Please contact support if you have any questions.
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
