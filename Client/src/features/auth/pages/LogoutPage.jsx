import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { revokeCurrentAuthToken } from "../../../api/auth.api";
import Loading from "../../../components/ui/Loading";
import { useAuth } from "../../../hooks/useAuth";

export function LogoutPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  useEffect(() => {
    let isMounted = true;

    async function runLogout() {
      try {
        // Auth token/state is cleared.
        await revokeCurrentAuthToken();
      } catch {
        // Local sign-out still runs even if token revoke fails.
      } finally {
        if (!isMounted) return;
        signOut();
        navigate("/login", { replace: true });
      }
    }

    runLogout();

    return () => {
      isMounted = false;
    };
  }, [navigate, signOut]);

  return <Loading />;
}
