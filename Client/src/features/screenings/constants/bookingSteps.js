export const BOOKING_STEPS = [
  { id: "screening-seats", label: "Screening & Seats", pathSuffix: "/seats" },
  { id: "summary", label: "Summary", pathSuffix: "/summary" },
  { id: "payment", label: "Payment", pathSuffix: "/payment" },
];

export function getStepIndex(stepId) {
  return BOOKING_STEPS.findIndex((step) => step.id === stepId);
}
