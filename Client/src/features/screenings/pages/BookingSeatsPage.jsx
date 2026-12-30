import { useEffect, useMemo, useState } from "react";
import { Link, createSearchParams, useParams } from "react-router-dom";
import { fetchScreeningSeats } from "../../../api/fetchScreenings";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatDateTime } from "../../../lib/date";
import { MAX_SEATS_PER_BOOKING } from "../../../config/constants";
import "../styles/seat-selection.css";

function isValidId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

export default function BookingSeatsPage({ preview = null }) {
  const { screeningId } = useParams();
  const [livePayload, setPayload] = useState(null);
  const payload = preview || livePayload;
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState("");
  const [seatLimitError, setSeatLimitError] = useState("");

  const screening = payload?.screening || null;
  const seatLayout = payload?.seatLayout || { rows: [], seatsPerRow: 0 };
  const seats = Array.isArray(payload?.seats) ? payload.seats : [];

  useEffect(() => {
    if (preview) return;
    if (!isValidId(screeningId)) {
      setError("Invalid screening id.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError("");

    fetchScreeningSeats(screeningId)
      .then((response) => {
        if (!isMounted) return;
        setPayload(response?.data || null);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || "Failed to load screening & seats page.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [screeningId, preview]);

  const title = useMemo(
    () => screening?.movie?.title || "Screening",
    [screening],
  );
  const seatMap = useMemo(
    () => new Map(seats.map((seat) => [seat.seatNumber, seat])),
    [seats],
  );
  const totalPrice = useMemo(() => {
    const ticketPrice = Number(screening?.price || 0);
    return selectedSeats.length * ticketPrice;
  }, [selectedSeats, screening]);

  const isContinueBlocked = selectedSeats.length === 0;

  function toggleSeat(seatNumber) {
    const seatInfo = seatMap.get(seatNumber);
    if (!seatInfo || seatInfo.status === "sold") return;

    setSelectedSeats((prev) => {
      if (prev.includes(seatNumber)) {
        setSeatLimitError("");
        return prev.filter((seat) => seat !== seatNumber);
      }

      if (prev.length >= MAX_SEATS_PER_BOOKING) {
        setSeatLimitError(
          `You can book a maximum of ${MAX_SEATS_PER_BOOKING} seats per transaction.`,
        );
        return prev;
      }

      setSeatLimitError("");
      return [...prev, seatNumber];
    });
  }

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;
  if (!screening) return <ErrorMessage message="Screening not found." />;

  return (
    <section className="seat-selection-page">
     
      <div className="seat-selection-shell">
        <header className="seat-selection-summary-bar">
          <div className="summary-group">
            <div className="summary-item">
              <span className="label">Movie</span>
              <strong className="value">{title}</strong>
            </div>
            <div className="summary-item">
              <span className="label">Date & Time</span>
              <strong className="value">
                {formatDateTime(screening.startTime)}
              </strong>
            </div>
            <div className="summary-item">
              <span className="label">Hall</span>
              <strong className="value">
                {screening.hall?.name} • {screening.hall?.hallType || "Standard"}
              </strong>
            </div>
            <div className="summary-item">
              <span className="label">Price</span>
              <strong className="value">
                ${Number(screening.price).toFixed(2)} / seat
              </strong>
            </div>
          </div>
        </header>

        <div className="seat-selection-layout">
          <div className="seat-area">
            <div className="seat-area-header">
              <p>{preview ? "Demo seat map · Try selecting seats. No reservation will be made." : "Select your seats to continue booking."}</p>
              
            </div>

            <div className="screen-container">
              <div className="screen-glow" />
              <span className="screen-label">Screen</span>
            </div>

            <div className="seat-selection-map">
              {seatLayout.rows.map((rowLabel) => (
                <div key={rowLabel} className="seat-row">
                  <span className="seat-row-label">{rowLabel}</span>

                  <div className="seat-row-grid">
                    {Array.from(
                      { length: seatLayout.seatsPerRow },
                      (_, index) => {
                        const seatNumber = `${rowLabel}${index + 1}`;
                        const seatInfo = seatMap.get(seatNumber);

                        const isSold = seatInfo?.status === "sold";
                        const isSelected = selectedSeats.includes(seatNumber);
                        const isExistingSeat = Boolean(seatInfo?.status);
                        const isWheelchair =
                          seatInfo?.seatType === "wheelchair";

                        if (!isExistingSeat)
                          return (
                            <span key={seatNumber} className="seat seat--missing" />
                          );

                        const seatStateText = isSold
                          ? "Sold or occupied"
                          : isSelected
                            ? "Selected"
                            : "Available";
                        const wheelchairText = isWheelchair
                          ? ", Wheelchair seat"
                          : "";

                        return (
                          <button
                            key={seatNumber}
                            className={`seat ${
                              isSold
                                ? "seat--sold"
                                : isSelected
                                  ? "seat--selected"
                                  : "seat--available"
                            } ${isWheelchair ? "seat--wheelchair" : ""}`}
                            disabled={isSold}
                            onClick={() => toggleSeat(seatNumber)}
                            aria-label={`${seatNumber}, ${seatStateText}${wheelchairText}`}
                            title={`${seatNumber} • ${seatStateText}${wheelchairText}`}
                          >
                            <span className="seat-number">{seatNumber}</span>
                            {isWheelchair ? (
                              <span className="seat-wheelchair-badge" aria-hidden>
                                W
                              </span>
                            ) : null}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="seat-selection-legend" aria-label="Seat legend">
              <div className="legend-item">
                <span className="legend-swatch seat--available" aria-hidden />
                <p>
                  <strong>Available</strong> 
                </p>
              </div>
              <div className="legend-item">
                <span className="legend-swatch seat--selected" aria-hidden />
                <p>
                  <strong>Selected</strong> 
                </p>
              </div>
              <div className="legend-item">
                <span className="legend-swatch seat--sold" aria-hidden />
                <p>
                  <strong>Sold</strong> 
                </p>
              </div>
              <div className="legend-item">
                <span
                  className="legend-swatch legend-swatch--wheelchair"
                  aria-hidden
                />
                <p>
                  <strong>Wheelchair Accessible Seat </strong> 
                </p>
              </div>
            </div>
          </div>

          <aside className="booking-panel">
            <div className="panel-section">
              <span className="label">Selected Seats</span>
              <div className="value">
                {selectedSeats.length ? selectedSeats.join(", ") : "-"}
              </div>
            </div>

            <div className="panel-section">
              <span className="label">Total</span>
              <div className="price">${totalPrice.toFixed(2)}</div>
            </div>
            <p className="booking-panel-note">
              Max {MAX_SEATS_PER_BOOKING} seats per booking.
            </p>
            {seatLimitError ? (
              <p className="booking-panel-error">{seatLimitError}</p>
            ) : null}

            {preview ? (
              <Link className="confirm-btn" to={`/movies/${screening.movie._id}/screenings`}>
                Back to showtimes
              </Link>
            ) : (
              <Link
                to={{
                  pathname: `/bookings/new/${screeningId}/payment`,
                  search: createSearchParams({
                    seats: selectedSeats.join(","),
                  }).toString(),
                }}
                className={`confirm-btn ${isContinueBlocked ? "is-disabled" : ""}`}
                onClick={(e) => isContinueBlocked && e.preventDefault()}
              >
                Continue to Payment
              </Link>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
