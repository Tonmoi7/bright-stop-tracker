import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { dispatchAlerts } from "./whatsapp.functions";
import type { Role } from "./session";

/** No background scheduler: only mounted, visible dashboards process their authorized queue. */
export function useWhatsappDispatch(role: Role, enabled: boolean) {
  const dispatch = useServerFn(dispatchAlerts);
  return useQuery({
    queryKey: ["whatsapp-dispatch", role], enabled,
    queryFn: () => dispatch({ data: { role } }),
    refetchInterval: 10_000, refetchIntervalInBackground: false, retry: false,
  });
}
