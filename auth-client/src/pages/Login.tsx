import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { useAuth } from "../context/auth-context";
import { getErrorMessage, getErrorStatus } from "../api/errors";
import { loginSchema, type LoginValues } from "../lib/schemas";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";

interface LoginState {
  from?: { pathname: string };
  registeredEmail?: string;
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as LoginState;
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: { email: state.registeredEmail ?? "", password: "" },
  });

  const onSubmit = async ({ email, password }: LoginValues) => {
    setServerError(null);
    try {
      await login(email, password);
      navigate(state.from?.pathname ?? "/profile", { replace: true });
    } catch (err) {
      setServerError(
        getErrorStatus(err) === 401
          ? "Email or password is incorrect. Check both and try again."
          : getErrorMessage(err, "Login failed. Please try again.")
      );
    }
  };

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back. Log in to manage your account and sessions."
      footer={
        <>
          New here?{" "}
          <Link component={RouterLink} to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <Stack
        component="form"
        noValidate
        spacing={2}
        onSubmit={handleSubmit(onSubmit)}
      >
        {state.registeredEmail && !serverError && (
          <Alert severity="success">
            Account created. Log in with your new password.
          </Alert>
        )}

        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus={!state.registeredEmail}
          error={!!errors.email}
          helperText={errors.email?.message}
          {...register("email")}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          autoFocus={!!state.registeredEmail}
          error={!!errors.password}
          helperText={errors.password?.message}
          {...register("password")}
        />

        {serverError && (
          <Alert severity="error" role="alert">
            {serverError}
          </Alert>
        )}

        <Button
          type="submit"
          variant="contained"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Logging in" : "Log in"}
        </Button>
      </Stack>
    </AuthLayout>
  );
}
