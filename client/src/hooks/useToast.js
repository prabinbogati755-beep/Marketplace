import { useContext } from "react";
import { ToastContext } from "../context/ToastContextInstance";

export function useToast() {
  return useContext(ToastContext);
}
