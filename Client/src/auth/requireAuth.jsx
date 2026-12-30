import { Navigate, useMatch } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();

  const seats = useMatch("/screenings/:screeningId/seats");

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ screeningId: seats?.params.screeningId }} />;
  }

  return children;
}
