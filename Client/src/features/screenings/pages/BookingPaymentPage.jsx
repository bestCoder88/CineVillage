import { useEffect, useMemo, useState } from "react";
import {
  Link,
  createSearchParams,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { fetchScreeningById, fetchScreeningSeats } from "../../../api/fetchScreenings";
import { createBooking } from "../../../api/fetchBookings";
import Loading from "../../../components/ui/Loading";
import ErrorMessage from "../../../components/ui/ErrorMessage";
import { formatDateTime } from "../../../lib/date";
import { MAX_SEATS_PER_BOOKING } from "../../../config/constants";
import { useAuth } from "../../../hooks/useAuth";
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

function validateSeatSelection(selectedSeats, seatsFromMap = []) {
  const normalized = Array.isArray(selectedSeats) ? selectedSeats : [];
  const uniqueSeats = [...new Set(normalized)];

  if (uniqueSeats.length === 0) {
    return {
      isValid: false,
      message: "No seats selected. Please return to seat selection.",
      seatNumbers: uniqueSeats,
    };
  }

  if (uniqueSeats.length > MAX_SEATS_PER_BOOKING) {
    return {
      isValid: false,
      message: `Maximum ${MAX_SEATS_PER_BOOKING} seats are allowed per transaction. Please reduce your selected seats.`,
      seatNumbers: uniqueSeats,
    };
  }

  if (uniqueSeats.length !== normalized.length) {
    return {
      isValid: false,
      message: "Duplicate seats detected. Please reselect your seats.",
      seatNumbers: uniqueSeats,
    };
  }

  const seatMap = new Map(
    (Array.isArray(seatsFromMap) ? seatsFromMap : []).map((seat) => [
      String(seat?.seatNumber || "").toUpperCase(),
      seat,
    ]),
  );

  const invalidSeats = uniqueSeats.filter((seatNumber) => !seatMap.has(seatNumber));
  if (invalidSeats.length > 0) {
    const quoted = invalidSeats.map((seat) => `"${seat}"`).join(", ");
    return {
      isValid: false,
      message: `Invalid seat selection: ${quoted}. Please return and choose again.`,
      seatNumbers: uniqueSeats,
    };
  }

  const takenSeats = uniqueSeats.filter((seatNumber) => {
    const seat = seatMap.get(seatNumber);
    return seat?.status === "sold";
  });

  if (takenSeats.length > 0) {
    if (takenSeats.length === 1) {
      return {
        isValid: false,
        message: `Seat ${takenSeats[0]} is already taken. Please choose another seat.`,
        seatNumbers: uniqueSeats,
      };
    }

    const seatList = takenSeats.join(", ");
    return {
      isValid: false,
      message: `Seats ${seatList} are already taken. Please choose other seats.`,
      seatNumbers: uniqueSeats,
    };
  }

  return {
    isValid: true,
    message: "",
    seatNumbers: uniqueSeats,
  };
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
  const { currentCustomer } = useAuth();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [seatValidationError, setSeatValidationError] = useState("");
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
    const profileName = String(currentCustomer?.username || "").trim();
    const profileMobile = String(currentCustomer?.phoneNumber || "").trim();
    const profileEmail = String(currentCustomer?.email || "").trim();

    if (profileName) {
      setFullName((prev) => (prev.trim() ? prev : profileName));
    }

    if (profileMobile) {
      setMobile((prev) => (prev.trim() ? prev : profileMobile));
    }

    if (profileEmail) {
      setEmail((prev) => (prev.trim() ? prev : profileEmail));
    }
  }, [currentCustomer]);

  useEffect(() => {
    if (!isValidId(screeningId)) {
      setError("Invalid screening id.");
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError("");
    
    //latest seat-map fetch on checkout load
    Promise.all([fetchScreeningById(screeningId), fetchScreeningSeats(screeningId)])
      .then(([screeningResponse, seatsResponse]) => {
        if (!isMounted) return;
        const screeningData = screeningResponse?.data || null;
        const latestSeats = Array.isArray(seatsResponse?.data?.seats)
          ? seatsResponse.data.seats
          : [];

        setPayload(screeningData);

        const validation = validateSeatSelection(selectedSeats, latestSeats);
        setSeatValidationError(validation.isValid ? "" : validation.message);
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
  }, [screeningId, selectedSeats]);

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
  const isCheckoutBlocked = !selectedSeats.length || !isFormValid || isSubmitting || Boolean(seatValidationError);

  async function handleConfirmPurchase() {
    if (isCheckoutBlocked) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    setSeatValidationError("");

//  second real-time revalidation right before booking submit:
// fetches latest seats again and blocks stale checkout
    try {
      const latestSeatsResponse = await fetchScreeningSeats(screeningId);
      const latestSeats = Array.isArray(latestSeatsResponse?.data?.seats)
        ? latestSeatsResponse.data.seats
        : [];

      const latestValidation = validateSeatSelection(selectedSeats, latestSeats);
      if (!latestValidation.isValid) {
        setSeatValidationError(latestValidation.message);
        return;
      }

      const response = await createBooking({
        screeningId,
        seatNumbers: latestValidation.seatNumbers,
        fullName,
        mobile,
        email,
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
            {seatValidationError ? (
              <p className="booking-payment-error booking-payment-error--summary">
                {seatValidationError}
              </p>
            ) : null}

            <button
              type="button"
              className="booking-pay-now-btn"
              onClick={handleConfirmPurchase}
              disabled={isCheckoutBlocked}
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
