import { z } from "zod";

/*
 * Client-side validation, mirroring the API's DTOs (RegisterDto, LoginDto)
 * so users see problems before submitting. The API still validates
 * everything; these rules only give faster feedback.
 */

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address")
  .max(254, "Email addresses can't be longer than 254 characters")
  .pipe(z.email("Enter a valid email address, like name@example.com"));

/** Password rules shown as a live checklist on the register form. */
export const PASSWORD_RULES = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "A lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "An uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "A number", test: (p: string) => /\d/.test(p) },
] as const;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(100, "Names can't be longer than 100 characters"),
    email,
    password: z
      .string()
      .max(72, "Passwords can't be longer than 72 characters")
      .refine(
        (p) => PASSWORD_RULES.every((rule) => rule.test(p)),
        "Your password doesn't meet all the requirements below"
      ),
    confirmPassword: z.string().min(1, "Repeat your password"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
