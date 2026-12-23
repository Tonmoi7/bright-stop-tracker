import { supabase } from "@/lib/supabase-client";

async function invokeEdgeFunction<T>(
  functionName: string,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(functionName, {
    body: { action, ...payload },
  });

  if (error) {
    const response = error.context;

    if (response instanceof Response) {
      try {
        const result = await response.clone().json();
        throw new Error(result.error || error.message);
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message !== error.message) {
          throw parseError;
        }
      }
    }

    throw new Error(error.message);
  }

  if (data === null) {
    throw new Error("The server returned an empty response.");
  }

  return data;
}

export function callAdminMembers<T>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  return invokeEdgeFunction<T>("admin-members", action, payload);
}

export function callWhatsappManager<T>(
  action: "dispatchAlerts" | "refreshAlertTemplate",
  payload: Record<string, unknown> = {},
): Promise<T> {
  return invokeEdgeFunction<T>("whatsapp-manager", action, payload);
}
