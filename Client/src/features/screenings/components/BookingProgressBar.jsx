import { Link } from "react-router-dom";
import { BOOKING_STEPS, getStepIndex } from "../constants/bookingSteps";

export function BookingProgressBar({ screeningId, currentStepId }) {
  const activeIndex = getStepIndex(currentStepId);

  return (
    <nav className="booking-progress" aria-label="Booking progress">
      {BOOKING_STEPS.map((step, index) => {
        const isActive = index === activeIndex;
        const isCompleted = index < activeIndex;
        const isLocked = index > activeIndex;

        return (
          <div key={step.id} className="booking-progress__step-wrap">
            <Link
              to={`/bookings/new/${screeningId}${step.pathSuffix}`}
              className={`booking-progress__step ${
                isActive ? "is-active" : isCompleted ? "is-completed" : ""
              }`}
              aria-current={isActive ? "step" : undefined}
              tabIndex={isLocked ? -1 : 0}
              onClick={isLocked ? (event) => event.preventDefault() : undefined}
            >
              <span className="booking-progress__index">{index + 1}</span>
              <span className="booking-progress__label">{step.label}</span>
            </Link>

            {index < BOOKING_STEPS.length - 1 ? (
              <span
                className={`booking-progress__line ${
                  index < activeIndex ? "is-completed" : ""
                }`}
                aria-hidden
              />
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
