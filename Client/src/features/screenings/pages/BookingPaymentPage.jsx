import { useEffect, useMemo, useState } from "react";
import {
  Link,
  createSearchParams,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { fetchScreeningById } from "../../../api/fetchScreenings";
import { createBooking } from "../../../api/fetchBookings";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatDateTime } from "../../../lib/date";
import "../styles/booking-payment.css";

function isValidId(value) {
  return /^[a-f\d]{24}$/i.test(String(value || ""));
}

function parseSeatNumbers(rawSeats) {
  return String(rawSeats || "")
    .split(",")
    .map((seat) => seat.trim().toUpperCase())
    .filter(Boolean);
}

const PAYMENT_METHODS = [
  { id: "card", label: "Credit / Debit Card", icon: "/card.png" },
  { id: "gpay", label: "Google Pay", icon: "/gpay.png" },
  { id: "apple", label: "Apple Pay", icon: "/apple.png" },
  { id: "paylah", label: "DBS PayLah!", icon: "/paylah.png" },
];

export default function BookingPaymentPage() {
  const { screeningId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0].id);

  const selectedSeats = useMemo(
    () => parseSeatNumbers(searchParams.get("seats")),
    [searchParams],
  );

  const screening = payload?.screening || payload || null;

  useEffect(() => {
    if (!isValidId(screeningId)) {
      setError("Invalid screening id.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError("");

    fetchScreeningById(screeningId)
      .then((response) => {
        if (!isMounted) return;
        setPayload(response?.data || null);
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || "Failed to load payment page.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [screeningId]);

  const totalPrice = useMemo(() => {
    const ticketPrice = Number(screening?.price || 0);
    return selectedSeats.length * ticketPrice;
  }, [selectedSeats, screening]);
  const ticketCount = selectedSeats.length;

  const isFormValid =
    fullName.trim() !== "" &&
    mobile.trim() !== "" &&
    email.trim() !== "" &&
    paymentMethod !== "";

  async function handleConfirmPurchase() {
    if (
      !selectedSeats.length ||
      !isFormValid ||
      isSubmitting
    ) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");

    try {
      const response = await createBooking({
        screeningId,
        seatNumbers: selectedSeats,
      });
      const bookingData = response?.data || {};
      navigate({
        pathname: `/bookings/new/${screeningId}/confirmation`,
        search: createSearchParams({
          bookingId: String(bookingData.bookingId || ""),
        }).toString(),
      });
    } catch (err) {
      if (err?.status === 409) {
        setSubmitError(
          "Some selected seats were already sold. Please return to seat selection and choose different seats.",
        );
      } else {
        setSubmitError(err?.message || "Failed to complete booking purchase.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;
  if (!screening) return <ErrorMessage message="Screening not found." />;

  return (
    <section className="booking-payment-page">
      <div className="booking-payment-shell">
        <header className="booking-payment-header">
          <h1>Complete Your Booking</h1>
          <p>Review your booking details and proceed with payment.</p>
        </header>

        <div className="booking-payment-layout">
          <div className="booking-payment-left">
            <section className="booking-payment-card">
              <h2>Contact Details</h2>
              <div className="booking-contact-grid">
                <label className="booking-field">
                  <span>Full Name</span>
                  <input
                    type="text"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                  />
                </label>
                <label className="booking-field">
                  <span>Mobile Number</span>
                  <input
                    type="tel"
                    placeholder="+65 9123 4567"
                    value={mobile}
                    onChange={(event) => setMobile(event.target.value)}
                  />
                </label>
                <label className="booking-field booking-field--full">
                  <span>Email Address</span>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              </div>
            </section>

            <section className="booking-payment-card">
              <h2>Payment Method</h2>
              <div className="booking-method-grid">
                {PAYMENT_METHODS.map((method) => (
                  <label
                    key={method.id}
                    className={`booking-method-option ${
                      paymentMethod === method.id ? "is-active" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-method"
                      value={method.id}
                      checked={paymentMethod === method.id}
                      onChange={(event) => setPaymentMethod(event.target.value)}
                    />
                    <span className="booking-method-badge">
                      <img
                        src={method.icon}
                        alt={method.label}
                        style={{
                          maxHeight: "56px",
                          maxWidth: "70%",
                          objectFit: "contain",
                        }}
                      />
                    </span>
                    <span className="booking-method-label">{method.label}</span>
                  </label>
                ))}
              </div>
            </section>

          </div>

          <aside className="booking-summary-card">
            <div className="booking-summary-meta">
              <span className="booking-payment-label">Movie</span>
              <p>{screening.movie?.title || "-"}</p>
            </div>
            <div className="booking-summary-meta">
              <span className="booking-payment-label">Date & Time</span>
              <p>{formatDateTime(screening.startAt)}</p>
            </div>
            <div className="booking-summary-meta">
              <span className="booking-payment-label">Hall</span>
              <p>
                {screening.hall?.name || "-"} •{" "}
                {screening.hall?.hallType || "Standard"}
              </p>
            </div>
            <div className="booking-summary-meta">
              <span className="booking-payment-label">Seats</span>
              <p>{selectedSeats.length ? selectedSeats.join(", ") : "-"}</p>
            </div>

            <div className="booking-summary-divider" />
            <div className="booking-summary-line">
              <span>
                Tickets ({ticketCount} x $
                {Number(screening.price || 0).toFixed(2)})
              </span>
              <strong>${totalPrice.toFixed(2)}</strong>
            </div>
            <div className="booking-summary-line booking-summary-total">
              <span>Total</span>
              <strong>${totalPrice.toFixed(2)}</strong>
            </div>

            {submitError ? (
              <p className="booking-payment-error booking-payment-error--summary">
                {submitError}
              </p>
            ) : null}

            <button
              type="button"
              className="booking-pay-now-btn"
              onClick={handleConfirmPurchase}
              disabled={
                !selectedSeats.length ||
                !isFormValid ||
                isSubmitting
              }
            >
              {isSubmitting ? "Processing..." : "Pay Now"}
            </button>
            <Link
              to={`/screenings/${screeningId}/seats`}
              className="booking-payment-link booking-payment-link--muted booking-payment-link--block"
            >
              Back to Seat Selection
            </Link>
          </aside>
        </div>
      </div>
    </section>
  );
}
