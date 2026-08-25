import { apiClient } from "./client";
import type { Token, User, UserRole } from "./types";

/**
 * POST /auth/login expects OAuth2PasswordRequestForm on the backend --
 * that means form-urlencoded fields named "username"/"password", NOT a
 * JSON body. "username" is the email; the backend endpoint is unchanged
 * from how it was originally built and tested.
 */
export async function login(email: string, password: string): Promise<Token> {
  const form = new URLSearchParams();
  form.append("username", email);
  form.append("password", password);

  const response = await apiClient.post<Token>("/auth/login", form, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  return response.data;
}

export async function register(
  name: string,
  email: string,
  password: string,
  role: UserRole
): Promise<User> {
  const response = await apiClient.post<User>("/auth/register", {
    name,
    email,
    password,
    role,
  });
  return response.data;
}
