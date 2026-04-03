import { Navigate, Outlet, createBrowserRouter } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { RequireAuth } from "../auth/requireAuth";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { RegisterPage } from "../features/auth/pages/RegisterPage";
import { LogoutPage } from "../features/auth/pages/LogoutPage";
import { ProfilePage } from "../features/auth/pages/ProfilePage";
import MovieList from "../features/movies/pages/MovieList";
import MovieDetail from "../features/movies/pages/MovieDetail";
import BookingSeatsPage from "../features/screenings/pages/BookingSeatsPage";
import BookingPaymentPage from "../features/screenings/pages/BookingPaymentPage";
import BookingConfirmationPage from "../features/screenings/pages/BookingConfirmationPage";
import BookingHistory from "../features/bookings/pages/BookingHistory";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      // Default entry.
      { index: true, element: <Navigate to="/movies" replace /> },

      // Public auth pages.
      { path: "login", element: <LoginPage /> },
      { path: "signup", element: <RegisterPage /> },

      {
        element: (
          <RequireAuth>
            <Outlet />
          </RequireAuth>
        ),
        children: [
          // Movie browsing.
          { path: "movies", element: <MovieList /> },
          { path: "tickets", element: <BookingHistory /> },
          { path: "profile", element: <ProfilePage /> },
          { path: "logout", element: <LogoutPage /> },
          // Movie detail with screening list
          { path: "movies/:movieId/screenings", element: <MovieDetail /> },

          // Seat selection page for a selected screening.
          {
            path: "screenings/:screeningId/seats",
            element: <BookingSeatsPage />,
          },

          // Payment flow for a selected screening.
          {
            path: "bookings/new/:screeningId/payment",
            element: <BookingPaymentPage />,
          },
          {
            path: "bookings/new/:screeningId/confirmation",
            element: <BookingConfirmationPage />,
          },
        ],
      },
    ],
  },
]);
