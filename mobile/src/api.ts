const BASE =
  process.env.EXPO_PUBLIC_API_URL || "https://chamba-backend-vurx.onrender.com";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  token?: string,
  body?: unknown,
  timeoutMs = 30000,
  method?: "GET" | "POST" | "PATCH" | "DELETE",
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(BASE + path, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok)
      throw new ApiError(
        data.error || "No pudimos completar la consulta.",
        response.status,
      );
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new Error(
      "No pudimos conectar. Revisá tu conexión y volvé a intentar.",
    );
  } finally {
    clearTimeout(timer);
  }
}
