import { useQuery } from "@tanstack/react-query";
import { callWhatsappManager } from "@/lib/edge-functions";
import type { Role } from "./session";

/** Process the authorized WhatsApp queue while the relevant dashboard is open. */
export function useWhatsappDispatch(role: Role, enabled: boolean) {
  return useQuery({
    queryKey: ["whatsapp-dispatch", role],
    enabled,
    queryFn: () =>
      callWhatsappManager<{
        sent: number;
        failed: number;
        status: string;
      }>("dispatchAlerts", { role }),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}
