import { useCallback } from "react";

import { useAuth } from "./useAuth";
import { useToast } from "./useToast";

export function useCustomerActionBlocker() {
  const { user } = useAuth();
  const toast = useToast();

  return useCallback(
    (message = "This action is only available to customer accounts.") => {
      if (!user || user.role === "customer") return false;
      toast(message, "warning");
      return true;
    },
    [toast, user]
  );
}
